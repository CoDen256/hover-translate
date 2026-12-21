import { VideoController } from "../core/videoController.ts";

export interface SegmentRecordingParams {
  /** The span to record, in page-time milliseconds, pad already applied. */
  spanStartMs: number;
  spanEndMs: number;
  mute: boolean;
  restorePosition: boolean;
}

export interface SegmentRecordingOutcome {
  success: boolean;
  cancelled?: boolean;
  error?: string;
  /** AudioOutboxService entry id holding the raw, untrimmed take. */
  audioOutboxId?: string;
  recordedDurationMs?: number;
}

export interface SegmentRecordingHandle {
  /** Wall-clock instant (Date.now()) the take started — for a progress UI. */
  startedAt: number;
  totalMs: number;
  cancel: () => void;
  outcome: Promise<SegmentRecordingOutcome>;
}

/**
 * segment-recording task 2.2 — the driver: capture player state → seek →
 * play → record (bounded, in the background/offscreen) → stop → restore.
 * The restore runs in a `finally` so it fires on every exit path — success,
 * a refused/failed take, and an explicit cancel alike (S4).
 */
export class SegmentRecordingService {
  constructor(private readonly videoController: VideoController) {}

  public run(params: SegmentRecordingParams): SegmentRecordingHandle {
    const totalMs = Math.max(0, params.spanEndMs - params.spanStartMs);
    const startedAt = Date.now();
    const saved = params.restorePosition ? this.videoController.capturePlaybackState() : null;

    let cancelRequested = false;
    const cancel = () => {
      cancelRequested = true;
      chrome.runtime.sendMessage({ action: "cancelSegmentRecording" }).catch(() => undefined);
    };

    const outcome: Promise<SegmentRecordingOutcome> = (async () => {
      try {
        this.videoController.seekTo(params.spanStartMs / 1000);
        await this.videoController.play();

        const response = await chrome.runtime.sendMessage({
          action: "startSegmentRecording",
          durationMs: totalMs,
          mute: params.mute,
        }) as { success: boolean; id?: string; durationMs?: number; error?: string; cancelled?: boolean };

        if (cancelRequested && !response?.success) {
          return { success: false, cancelled: true };
        }
        if (!response?.success) {
          return { success: false, error: response?.error ?? "recording failed", cancelled: !!response?.cancelled };
        }
        return { success: true, audioOutboxId: response.id, recordedDurationMs: response.durationMs };
      } catch (error) {
        return { success: false, error: error instanceof Error ? error.message : "recording failed" };
      } finally {
        // S4: restore on EVERY exit path, including a thrown error above.
        if (saved) await this.videoController.restorePlaybackState(saved);
      }
    })();

    return { startedAt, totalMs, cancel, outcome };
  }
}
