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
 * segment-recording task 2.2 — the driver: arm the recorder → capture
 * player state → seek → play → wait out the span → stop → restore.
 *
 * bug 3 fix: arming happens BEFORE the seek now (it used to be the other
 * way round — seek+play, then a round-trip to the background that could
 * create a whole offscreen document before the recorder actually started,
 * losing the first slice of every take to that setup latency). Arming
 * first means there is no setup latency left inside the recorded window at
 * all, so there's nothing for the trim-bar math to compensate for.
 *
 * The restore runs in a `finally` so it fires on every exit path — success,
 * a refused/failed take, and an explicit cancel alike (S4).
 */
export class SegmentRecordingService {
  constructor(private readonly videoController: VideoController) {}

  public run(params: SegmentRecordingParams): SegmentRecordingHandle {
    const totalMs = Math.max(0, params.spanEndMs - params.spanStartMs);
    // Overwritten once the take actually starts playing (below) — the
    // progress UI should count from when the recorded window began, not
    // from when arming was requested.
    let startedAt = Date.now();
    const saved = params.restorePosition ? this.videoController.capturePlaybackState() : null;

    let cancelRequested = false;
    let cancelWait: (() => void) | null = null;
    const cancel = () => {
      cancelRequested = true;
      cancelWait?.();
    };

    const outcome: Promise<SegmentRecordingOutcome> = (async () => {
      try {
        const armResponse = await chrome.runtime.sendMessage({
          action: "armSegmentRecording",
          mute: params.mute,
        }) as { success: boolean; error?: string };

        if (!armResponse?.success) {
          return { success: false, error: armResponse?.error ?? "recording failed" };
        }
        if (cancelRequested) {
          await chrome.runtime.sendMessage({ action: "cancelSegmentRecording" }).catch(() => undefined);
          return { success: false, cancelled: true };
        }

        // The recorder is confirmed armed — NOW seek/play, so nothing
        // between "armed" and "playing the span" can eat into the take.
        startedAt = Date.now();
        this.videoController.seekTo(params.spanStartMs / 1000);
        await this.videoController.play();

        // Cancellable wait: a cancel mid-take resolves this immediately
        // rather than after the full duration (task 2.4).
        await new Promise<void>((resolve) => {
          const timer = setTimeout(resolve, totalMs);
          cancelWait = () => {
            clearTimeout(timer);
            resolve();
          };
        });
        cancelWait = null;

        if (cancelRequested) {
          await chrome.runtime.sendMessage({ action: "cancelSegmentRecording" }).catch(() => undefined);
          return { success: false, cancelled: true };
        }

        const response = await chrome.runtime.sendMessage({
          action: "stopSegmentRecording",
        }) as { success: boolean; id?: string; durationMs?: number; error?: string };

        if (!response?.success) {
          return { success: false, error: response?.error ?? "recording failed" };
        }
        return { success: true, audioOutboxId: response.id, recordedDurationMs: response.durationMs };
      } catch (error) {
        return { success: false, error: error instanceof Error ? error.message : "recording failed" };
      } finally {
        // S4: restore on EVERY exit path, including a thrown error above.
        if (saved) await this.videoController.restorePlaybackState(saved);
      }
    })();

    return {
      get startedAt() { return startedAt; },
      totalMs,
      cancel,
      outcome,
    };
  }
}
