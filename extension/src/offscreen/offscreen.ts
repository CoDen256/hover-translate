import { AudioOutboxService } from "../common/services/audioOutboxService.ts";
import { trimAudioBlob } from "../common/audio/trimAudio.ts";

// Recorder + local persistence. Writes the finished clip directly into
// IndexedDB (a standard web API, available in this document regardless of
// whether chrome.storage is) instead of handing the raw bytes back to the
// background over chrome.runtime.sendMessage — passing a multi-second
// audio ArrayBuffer through extension messaging is an unnecessary risk
// (message-size limits, serialization edge cases) for no benefit, since
// this document can just store it itself and return a lightweight
// {id, durationMs} instead.
const TIMESLICE_MS = 1000;

interface Chunk {
  blob: Blob;
  timestamp: number;
}

interface OffscreenMessage {
  target?: string;
  action?: string;
  streamId?: string;
  tabTitle?: string;
  tabUrl?: string;
  // segment-recording: suppress the monitor <audio> re-pipe so the take
  // records without playing out loud (judgment call 3 — see
  // tabAudioRecorderService.ts).
  mute?: boolean;
  takeId?: string;
  id?: string;
  selStartMs?: number;
  selEndMs?: number;
}

const audioOutboxService = new AudioOutboxService();

// segment-recording fix-loop-round-3 (T-21): `chrome.runtime.sendMessage`
// is documented as JSON-only ("This message should be a JSON-ifiable
// object") — an `ArrayBuffer` handed to `sendResponse` survives the trip
// as `{}` (it has no own enumerable properties), so the content script
// built a `Blob` out of garbage and `MEDIA_ERR_SRC_NOT_SUPPORTED` was
// guaranteed, not incidental. Base64 is the JSON-safe encoding; see the
// matching decode in inlineCaptureSurfaceService.ts.
function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const CHUNK_SIZE = 0x8000; // avoid a call-stack blowup from one huge spread/apply
  for (let i = 0; i < bytes.length; i += CHUNK_SIZE) {
    binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK_SIZE));
  }
  return btoa(binary);
}

// The raw tabCapture stream (holds both the audio track we use and a video
// track we never use) — kept only so stopRecording() can stop every track
// it opened.
let rawStream: MediaStream | null = null;
let recorder: MediaRecorder | null = null;
let chunks: Chunk[] = [];
let monitorAudio: HTMLAudioElement | null = null;
let recordingStartedAt = 0;
// Which segment take the recorder belongs to; null for the pill's recording.
// A stop or discard naming any other take is stale and must not touch it.
let activeTakeId: string | null = null;

async function startRecording(streamId: string, mute = false, takeId: string | null = null): Promise<number> {
  // The background refuses this first, but it forgets the pill's recording if
  // Chrome restarts it. Minutes of audio must not be dropped for a short take.
  if (takeId && isRecording() && activeTakeId === null) {
    throw new Error("a recording is already running");
  }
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
  const audioTracks = rawStream.getAudioTracks();
  if (audioTracks.length === 0) {
    releaseMedia();
    throw new Error("tab capture returned no audio track — is the tab actually playing sound?");
  }
  const audioStream = new MediaStream(audioTracks);

  // chrome.tabCapture silences the tab's own audio output once captured —
  // documented Chrome behavior. Re-piping the captured stream back out
  // through an <audio> element is what keeps the tab audible while
  // recording (task 13.6). MediaRecorder below reads straight off
  // `audioStream`, independent of whether anything plays it, so skipping
  // this re-pipe (segment-recording's `mute` take) silences the operator's
  // speakers without silencing what gets recorded.
  if (!mute) {
    monitorAudio = new Audio();
    monitorAudio.srcObject = audioStream;
    monitorAudio.play().catch((error) => console.error("[HoverTranslate] monitor playback failed:", error));
  }

  chunks = [];
  recordingStartedAt = Date.now();
  recorder = new MediaRecorder(audioStream, { mimeType: "audio/webm" });
  recorder.ondataavailable = (event: BlobEvent) => {
    if (event.data.size === 0) return;
    chunks.push({ blob: event.data, timestamp: Date.now() });
  };
  const started = new Promise<void>((resolve) => { recorder!.onstart = () => resolve(); });
  recorder.start(TIMESLICE_MS);
  await started;
  recordingStartedAt = Date.now();
  activeTakeId = takeId;
  return recordingStartedAt;
}

/** How long the clip really plays for. MediaRecorder's webm carries no
 *  duration, and it need not equal the wall-clock time. */
async function decodedDurationMs(clip: Blob): Promise<number> {
  // Offline: a live AudioContext opens the audio device, which can take seconds.
  const context = new OfflineAudioContext(1, 1, 48_000);
  return (await context.decodeAudioData(await clip.arrayBuffer())).duration * 1000;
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

// Stops without persisting anything — used when starting a new recording
// (if one was already running).
async function stopAndDiscard(): Promise<void> {
  if (recorder && recorder.state !== "inactive") {
    await new Promise<void>((resolve) => {
      recorder!.onstop = () => resolve();
      recorder!.stop();
    });
  }
  recorder = null;
  activeTakeId = null;
  chunks = [];
  releaseMedia();
}

function isRecording(): boolean {
  return recorder !== null && recorder.state === "recording";
}

async function finishRecording(
  tabTitle: string,
  tabUrl: string,
  takeId: string | null = null,
): Promise<{ id: string; durationMs: number; missingHeadMs?: number } | { error: string }> {
  if (!recorder || recorder.state === "inactive" || activeTakeId !== takeId) {
    return { error: "not recording" };
  }

  const activeRecorder = recorder;
  const startedAt = recordingStartedAt;
  await new Promise<void>((resolve) => {
    activeRecorder.onstop = () => resolve();
    activeRecorder.stop();
  });

  let durationMs = Date.now() - startedAt;
  releaseMedia();
  recorder = null;
  activeTakeId = null;

  if (chunks.length === 0) {
    chunks = [];
    return { error: "no audio was captured" };
  }

  const ordered = [...chunks].sort((a, b) => a.timestamp - b.timestamp);
  const clip = new Blob(ordered.map((c) => c.blob), { type: "audio/webm" });
  chunks = [];

  // A segment take is trimmed by position, so audio the recorder lacks at the
  // start (or has extra: then this is negative) has to be accounted for.
  let missingHeadMs: number | undefined;
  if (takeId) {
    const decodedMs = await decodedDurationMs(clip);
    missingHeadMs = durationMs - decodedMs;
    durationMs = decodedMs;
  }

  const id = crypto.randomUUID();
  await audioOutboxService.add({
    id,
    audio: clip,
    createdAt: Date.now(),
    durationMs,
    tabTitle,
    tabUrl,
  });

  return { id, durationMs, missingHeadMs };
}

chrome.runtime.onMessage.addListener((message: OffscreenMessage, _sender, sendResponse) => {
  if (message?.target !== "offscreen") return undefined;

  if (message.action === "startTabRecording" && message.streamId) {
    startRecording(message.streamId, message.mute, message.takeId)
      .then((startedAt) => sendResponse({ success: true, startedAt }))
      .catch((error) => sendResponse({ success: false, error: error?.message ?? String(error) }));
    return true;
  }

  // segment-recording fix-loop-round-2 (T-21 bug A): the content-script
  // panel cannot read IndexedDB itself (it runs in the PAGE's origin, not
  // the extension's — only background/offscreen share that origin), so a
  // one-off preview needs its bytes relayed over messaging. A single take
  // is bounded by `segmentRecording.hardCapSeconds` (seconds, not minutes)
  // so transferring it once for a play button is the "simpler and correct"
  // option the task called out, unlike the per-chunk round-trip the
  // comment above rules out for every recorded second.
  if (message.action === "getAudioOutboxEntryBytes" && message.id) {
    (async () => {
      const entry = await audioOutboxService.get(message.id as string);
      if (!entry) {
        sendResponse({ success: false, error: "recording not found" });
        return;
      }
      const bytes = await entry.audio.arrayBuffer();
      sendResponse({
        success: true,
        base64: arrayBufferToBase64(bytes),
        mimeType: entry.audio.type || "audio/webm",
        durationMs: entry.durationMs,
      });
    })().catch((error) => sendResponse({ success: false, error: error?.message ?? String(error) }));
    return true;
  }

  // segment-recording 4.1: trims an already-persisted entry to the
  // operator's selection and overwrites it in place — the outbox keeps
  // exactly one entry per take, never an untrimmed one left behind.
  if (message.action === "trimAudioOutboxEntry" && message.id) {
    const { id, selStartMs = 0, selEndMs = 0 } = message;
    (async () => {
      const entry = await audioOutboxService.get(id);
      if (!entry) {
        sendResponse({ success: false, error: "recording not found" });
        return;
      }
      const trimmed = await trimAudioBlob(entry.audio, selStartMs, selEndMs);
      const durationMs = Math.max(0, selEndMs - selStartMs);
      await audioOutboxService.add({ ...entry, audio: trimmed, durationMs });
      sendResponse({ success: true, id, durationMs });
    })().catch((error) => sendResponse({ success: false, error: error?.message ?? String(error) }));
    return true;
  }

  if (message.action === "stopTabRecording") {
    finishRecording(message.tabTitle ?? "", message.tabUrl ?? "", message.takeId).then((result) => {
      if ("error" in result) {
        sendResponse({ success: false, error: result.error });
      } else {
        sendResponse({ success: true, ...result });
      }
    }).catch((error) => sendResponse({ success: false, error: error?.message ?? String(error) }));
    return true;
  }

  if (message.action === "discardTabRecording") {
    if ((message.takeId ?? null) !== activeTakeId) {
      sendResponse({ success: true });
      return undefined;
    }
    stopAndDiscard().then(() => sendResponse({ success: true }));
    return true;
  }

  if (message.action === "removeAudioOutboxEntry" && message.id) {
    audioOutboxService.remove(message.id)
      .then(() => sendResponse({ success: true }))
      .catch((error) => sendResponse({ success: false, error: error?.message ?? String(error) }));
    return true;
  }

  if (message.action === "getRecordingState") {
    sendResponse({ recording: isRecording() });
    return undefined;
  }

  return undefined;
});
