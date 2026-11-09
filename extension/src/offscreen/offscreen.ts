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

let stream: MediaStream | null = null;
let recorder: MediaRecorder | null = null;
let chunks: Chunk[] = [];
let monitorAudio: HTMLAudioElement | null = null;

function trimOldChunks(): void {
  const cutoff = Date.now() - ROLLING_WINDOW_MS;
  chunks = chunks.filter((c) => c.timestamp >= cutoff);
}

async function startRecording(streamId: string): Promise<void> {
  stopRecording();

  stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      mandatory: {
        chromeMediaSource: "tab",
        chromeMediaSourceId: streamId,
      },
    } as MediaTrackConstraints,
  });

  // chrome.tabCapture silences the tab's own audio output once captured —
  // documented Chrome behavior, not something this session needed to
  // verify live. Re-piping the captured stream back out through a <audio>
  // element is what keeps the tab audible while recording (task 13.6).
  monitorAudio = new Audio();
  monitorAudio.srcObject = stream;
  monitorAudio.play().catch((error) => console.error("[HoverTranslate] monitor playback failed:", error));

  recorder = new MediaRecorder(stream, { mimeType: "audio/webm" });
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
  stream?.getTracks().forEach((track) => track.stop());
  stream = null;
  if (monitorAudio) {
    monitorAudio.pause();
    monitorAudio.srcObject = null;
    monitorAudio = null;
  }
  chunks = [];
}

async function keepRecording(): Promise<{ sha256: string; durationMs: number } | { error: string }> {
  if (chunks.length === 0) {
    return { error: "no buffered audio — recording may not be active" };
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
      .catch((error) => sendResponse({ success: false, error: error?.message }));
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

  return undefined;
});
