import { StabburClient } from "../common/services/StabburClient.ts";

// Rolling buffer window (D11): long enough to comfortably cover a full
// subtitle line plus the operator's reaction time to press "keep that"
// after hearing it, short enough that memory use stays bounded on a long
// session. 30s was picked as that balance — not measured against real
// subtitle timing data, so revisit if it reads as too short/long in use.
const ROLLING_WINDOW_MS = 30_000;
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

const stabburClient = new StabburClient();

// The raw tabCapture stream (holds both the audio track we use and a video
// track we never use) — kept only so stopRecording() can stop every track
// it opened.
let rawStream: MediaStream | null = null;
let recorder: MediaRecorder | null = null;
let chunks: Chunk[] = [];
let monitorAudio: HTMLAudioElement | null = null;

function trimOldChunks(): void {
  const cutoff = Date.now() - ROLLING_WINDOW_MS;
  chunks = chunks.filter((c) => c.timestamp >= cutoff);
}

async function startRecording(streamId: string): Promise<void> {
  stopRecording();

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
  // used — stop it immediately so it isn't held open for nothing, and
  // build an audio-only stream for the monitor/recorder below (a stopped-
  // but-present video track in a MediaRecorder's input can produce a
  // malformed container).
  rawStream.getVideoTracks().forEach((track) => track.stop());
  const audioStream = new MediaStream(rawStream.getAudioTracks());

  // chrome.tabCapture silences the tab's own audio output once captured —
  // documented Chrome behavior, not something this session needed to
  // verify live. Re-piping the captured stream back out through a <audio>
  // element is what keeps the tab audible while recording (task 13.6).
  monitorAudio = new Audio();
  monitorAudio.srcObject = audioStream;
  monitorAudio.play().catch((error) => console.error("[HoverTranslate] monitor playback failed:", error));

  recorder = new MediaRecorder(audioStream, { mimeType: "audio/webm" });
  recorder.ondataavailable = (event: BlobEvent) => {
    if (event.data.size === 0) return;
    chunks.push({ blob: event.data, timestamp: Date.now() });
    trimOldChunks();
  };
  recorder.start(TIMESLICE_MS);
}

function stopRecording(): void {
  recorder?.stop();
  recorder = null;
  rawStream?.getTracks().forEach((track) => track.stop());
  rawStream = null;
  if (monitorAudio) {
    monitorAudio.pause();
    monitorAudio.srcObject = null;
    monitorAudio = null;
  }
  chunks = [];
}

function isRecording(): boolean {
  return recorder !== null && recorder.state === "recording";
}

async function keepRecording(): Promise<{ sha256: string; durationMs: number } | { error: string }> {
  if (!isRecording()) {
    return { error: "not recording — press start first" };
  }
  if (chunks.length === 0) {
    return { error: "recording just started — no audio buffered yet, wait a second and try again" };
  }

  trimOldChunks();
  const ordered = [...chunks].sort((a, b) => a.timestamp - b.timestamp);
  const wideClip = new Blob(ordered.map((c) => c.blob), { type: "audio/webm" });
  const durationMs = ordered[ordered.length - 1].timestamp - ordered[0].timestamp + TIMESLICE_MS;

  try {
    const { sha256 } = await stabburClient.uploadBlob(wideClip);
    return { sha256, durationMs };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "upload failed" };
  }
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
    stopRecording();
    sendResponse({ success: true });
    return undefined;
  }

  if (message.action === "keepTabRecording") {
    keepRecording().then(sendResponse);
    return true;
  }

  if (message.action === "getRecordingState") {
    sendResponse({ recording: isRecording(), bufferedMs: chunks.length * TIMESLICE_MS });
    return undefined;
  }

  return undefined;
});
