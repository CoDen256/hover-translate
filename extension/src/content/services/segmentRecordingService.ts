import { VideoController } from "../core/videoController.ts";

export interface SegmentRecordingParams {
  /** The span to record, in page-time milliseconds, pad already applied. */
  spanStartMs: number;
  spanEndMs: number;
  mute: boolean;
  /** Whether a SUCCESSFUL take returns the player to where it was. A
   *  cancelled or failed one always does. */
  restorePosition: boolean;
}

export interface SegmentRecordingOutcome {
  success: boolean;
  cancelled?: boolean;
  error?: string;
  /** Whether the player was put back where it was found. */
  restored?: boolean;
  /** AudioOutboxService entry id holding the raw, untrimmed take. */
  audioOutboxId?: string;
  /** Where in the clip `spanStartMs` is heard. The recorder starts before
   *  the player does, so this is never quite zero. */
  leadMs?: number;
  /** How much of the span, from its start, the clip really holds. */
  recordedDurationMs?: number;
}

export interface SegmentRecordingHandle {
  /** Wall-clock instant the span began playing; null until it has. */
  readonly startedAt: number | null;
  totalMs: number;
  cancel: () => void;
  outcome: Promise<SegmentRecordingOutcome>;
}

const POLL_MS = 40;
const KEEP_ALIVE_MS = 10_000;
const STOP_TIMEOUT_MS = 15_000;
/** How far the player may stray from real time before the clip no longer
 *  holds what it should: a stall, or somebody skipping. */
const MAX_DRIFT_MS = 250;
const CLOCK_SETTLE_MS = 500;
const CAPTURE_TAIL_MS = 100;

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Drives one take: park the player at the span's start → start the recorder
 * → play → stop at the span's end → restore.
 *
 * The recorder and the player cannot be started at the same instant, so the
 * offset between them is measured, not assumed: `leadMs` says where the span
 * begins inside the clip. The end is read off the player's own clock.
 */
export class SegmentRecordingService {
  constructor(private readonly videoController: VideoController) {}

  public run(params: SegmentRecordingParams): SegmentRecordingHandle {
    const totalMs = Math.max(0, params.spanEndMs - params.spanStartMs);
    const takeId = crypto.randomUUID();
    const video = this.videoController;
    const saved = video.capturePlaybackState();
    let startedAt: number | null = null;

    let cancelRequested = false;
    let signalCancel: () => void = () => undefined;
    const cancelled = new Promise<void>((resolve) => { signalCancel = resolve; });
    const cancel = () => {
      cancelRequested = true;
      signalCancel();
    };
    // async: with the extension reloaded underneath, sendMessage throws
    // outright, and that must not get past the restore below.
    const send = async <T>(action: string, extra: object = {}): Promise<T> => (
      chrome.runtime.sendMessage({ action, takeId, ...extra })
    );
    const discard = () => send("cancelSegmentRecording").catch(() => undefined);

    // The page is going away: this script will not live to see the outcome.
    const onPageHide = () => {
      cancel();
      discard();
    };
    window.addEventListener("pagehide", onPageHide);
    const keepAlive = setInterval(() => {
      send("segmentRecordingKeepAlive").catch(() => undefined);
    }, KEEP_ALIVE_MS);

    const take = async (): Promise<SegmentRecordingOutcome> => {
      await Promise.race([video.beginTake(params.spanStartMs / 1000), cancelled]);
      if (cancelRequested) return { success: false, cancelled: true };

      const armed = await send<{ success: boolean; startedAt?: number; error?: string }>(
        "armSegmentRecording", { mute: params.mute },
      );
      if (cancelRequested) {
        await discard();
        return { success: false, cancelled: true };
      }
      if (!armed?.success || armed.startedAt == null) {
        return { success: false, error: armed?.error ?? "recording failed" };
      }

      await Promise.race([video.play(), cancelled]);

      // Follow the player to the span's end.
      let leadMs: number | null = null;
      let firstOffset: number | null = null;
      const deadline = Date.now() + totalMs + 10_000;
      let position = params.spanStartMs;
      let problem: string | null = null;
      while (!cancelRequested) {
        const now = Date.now();
        const playback = video.playback;
        if (!playback || (saved && playback.src !== saved.src)) problem = "the page switched to another video";
        else if (playback.paused && !playback.ended) problem = "the video did not keep playing";
        else if (playback.rate !== 1) problem = "the playback speed changed during the take";
        else if (now > deadline) problem = "the video stalled";
        if (problem || !playback) break;

        position = playback.timeMs;
        const playedMs = position - params.spanStartMs;
        if (playedMs > 0) {
          const offset = now - armed.startedAt - playedMs;
          startedAt ??= now - playedMs;
          leadMs ??= offset;
          firstOffset ??= offset;
          if (Math.abs(offset - firstOffset) > MAX_DRIFT_MS) {
            problem = offset > firstOffset ? "the video stalled during the take" : "the video was skipped during the take";
            break;
          }
          // A player's clock runs ahead for its first moments and then
          // settles; only the settled offset matches what is heard.
          if (playedMs < CLOCK_SETTLE_MS) leadMs = offset;
        }
        if (playback.ended || position >= params.spanEndMs) break;
        await Promise.race([sleep(Math.max(5, Math.min(POLL_MS, params.spanEndMs - position))), cancelled]);
      }
      if (cancelRequested || problem || leadMs === null) {
        await discard();
        if (cancelRequested) return { success: false, cancelled: true };
        return { success: false, error: problem ?? "the video did not play" };
      }

      // Let the last of the sound reach the recorder, then stand still while
      // the clip is saved.
      await Promise.race([sleep(CAPTURE_TAIL_MS), cancelled]);
      video.pause();

      const stopped = await Promise.race([
        send<{ success: boolean; id?: string; durationMs?: number; missingHeadMs?: number; error?: string }>(
          "stopSegmentRecording",
        ),
        sleep(STOP_TIMEOUT_MS).then(() => ({
          success: false, error: "the recorder did not answer", id: undefined, durationMs: undefined, missingHeadMs: 0,
        })),
      ]);
      if (!stopped?.success || !stopped.id || stopped.durationMs == null) {
        await discard();
        return cancelRequested
          ? { success: false, cancelled: true }
          : { success: false, error: stopped?.error ?? "recording failed" };
      }
      if (cancelRequested) {
        await send("discardSegmentClip", { id: stopped.id }).catch(() => undefined);
        return { success: false, cancelled: true };
      }

      const lead = Math.max(0, leadMs - (stopped.missingHeadMs ?? 0));
      return {
        success: true,
        audioOutboxId: stopped.id,
        leadMs: lead,
        recordedDurationMs: Math.max(0, Math.min(position - params.spanStartMs, totalMs, stopped.durationMs - lead)),
      };
    };

    const outcome = (async (): Promise<SegmentRecordingOutcome> => {
      let result: SegmentRecordingOutcome;
      try {
        result = await take();
      } catch (error) {
        await discard();
        result = { success: false, error: error instanceof Error ? error.message : "recording failed" };
      }
      clearInterval(keepAlive);
      window.removeEventListener("pagehide", onPageHide);
      video.endTake();
      let restored = false;
      if (saved && (params.restorePosition || !result.success)) restored = await video.restorePlaybackState(saved);
      else if (saved) video.restorePlaybackRate(saved);
      return { ...result, restored };
    })();

    return {
      get startedAt() { return startedAt; },
      totalMs,
      cancel,
      outcome,
    };
  }
}
