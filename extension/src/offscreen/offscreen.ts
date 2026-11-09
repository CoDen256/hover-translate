// Pure recorder — no stabbur/storage calls here at all. Keeping this
// document's job to exactly "turn a tabCapture stream into audio bytes
// and hand them back" avoids relying on whatever this context does or
// doesn't support beyond getUserMedia/MediaRecorder, and keeps every
// chrome.storage-touching call (uploads, outbox, history) in the
// background, where it's known to work.
const TIMESLICE_MS = 1000;

interface Chunk {
  blob: Blob;
  timestamp: number;
}

interface OffscreenMessage {
  target?: string;
  action?: string;
  streamId?: string;
}

// The raw tabCapture stream (holds both the audio track we use and a video
// track we never use) — kept only so stopRecording() can stop every track
// it opened.
let rawStream: MediaStream | null = null;
let recorder: MediaRecorder | null = null;
let chunks: Chunk[] = [];
let monitorAudio: HTMLAudioElement | null = null;
let recordingStartedAt = 0;

async function startRecording(streamId: string): Promise<void> {
  await stopAndDiscard();

  // Chrome's legacy chromeMediaSource/chromeMediaSourceId constraint
  // (the only way to consume a tabCapture stream id) requires BOTH audio
  // and video mandatory blocks even when only audio is wanted — omitting
  // video here makes getUserMedia reject outright on current Chrome.
  // Confirmed against Chrome's own offscreen-recording sample, not
  // guessed — this was the actual bug blocking every recording attempt.
  const constraints = {
    audio: {
      mandatory: {
        chromeMediaSource: "tab",
        chromeMediaSourceId: streamId,
      },
    },
    video: {
      mandatory: {
        chromeMediaSource: "tab",
        chromeMediaSourceId: streamId,
      },
    },
  } as unknown as MediaStreamConstraints;

  rawStream = await navigator.mediaDevices.getUserMedia(constraints);

  // The video track is required to obtain the stream at all, but never
  // used — stop it immediately, and build an audio-only stream for the
  // monitor/recorder below (a stopped-but-present video track in a
  // MediaRecorder's input can produce a malformed container).
  rawStream.getVideoTracks().forEach((track) => track.stop());
  const audioStream = new MediaStream(rawStream.getAudioTracks());

  // chrome.tabCapture silences the tab's own audio output once captured —
  // documented Chrome behavior. Re-piping the captured stream back out
  // through an <audio> element is what keeps the tab audible while
  // recording (task 13.6).
  monitorAudio = new Audio();
  monitorAudio.srcObject = audioStream;
  monitorAudio.play().catch((error) => console.error("[HoverTranslate] monitor playback failed:", error));

  chunks = [];
  recordingStartedAt = Date.now();
  recorder = new MediaRecorder(audioStream, { mimeType: "audio/webm" });
  recorder.ondataavailable = (event: BlobEvent) => {
    if (event.data.size === 0) return;
    chunks.push({ blob: event.data, timestamp: Date.now() });
  };
  recorder.start(TIMESLICE_MS);
}

function releaseMedia(): void {
  rawStream?.getTracks().forEach((track) => track.stop());
  rawStream = null;
  if (monitorAudio) {
    monitorAudio.pause();
    monitorAudio.srcObject = null;
    monitorAudio = null;
  }
}

// Stops without producing a result — used when starting a new recording
// (if one was already running) or on an explicit discard.
async function stopAndDiscard(): Promise<void> {
  if (recorder && recorder.state !== "inactive") {
    await new Promise<void>((resolve) => {
      recorder!.onstop = () => resolve();
      recorder!.stop();
    });
  }
  recorder = null;
  chunks = [];
  releaseMedia();
}

function isRecording(): boolean {
  return recorder !== null && recorder.state === "recording";
}

async function finishRecording(): Promise<{ buffer: ArrayBuffer; mimeType: string; durationMs: number } | { error: string }> {
  if (!recorder || recorder.state === "inactive") {
    return { error: "not recording" };
  }

  const activeRecorder = recorder;
  await new Promise<void>((resolve) => {
    activeRecorder.onstop = () => resolve();
    activeRecorder.stop();
  });

  const durationMs = Date.now() - recordingStartedAt;
  releaseMedia();
  recorder = null;

  if (chunks.length === 0) {
    chunks = [];
    return { error: "no audio was captured" };
  }

  const ordered = [...chunks].sort((a, b) => a.timestamp - b.timestamp);
  const clip = new Blob(ordered.map((c) => c.blob), { type: "audio/webm" });
  chunks = [];

  const buffer = await clip.arrayBuffer();
  return { buffer, mimeType: clip.type, durationMs };
}

chrome.runtime.onMessage.addListener((message: OffscreenMessage, _sender, sendResponse) => {
  if (message?.target !== "offscreen") return undefined;

  if (message.action === "startTabRecording" && message.streamId) {
    startRecording(message.streamId)
      .then(() => sendResponse({ success: true }))
      .catch((error) => sendResponse({ success: false, error: error?.message ?? String(error) }));
    return true;
  }

  if (message.action === "stopTabRecording") {
    finishRecording().then((result) => {
      if ("error" in result) {
        sendResponse({ success: false, error: result.error });
      } else {
        // ArrayBuffer is structured-clonable over chrome.runtime messaging —
        // no base64/JSON round trip needed.
        sendResponse({ success: true, ...result });
      }
    });
    return true;
  }

  if (message.action === "discardTabRecording") {
    stopAndDiscard().then(() => sendResponse({ success: true }));
    return true;
  }

  if (message.action === "getRecordingState") {
    sendResponse({ recording: isRecording() });
    return undefined;
  }

  return undefined;
});
