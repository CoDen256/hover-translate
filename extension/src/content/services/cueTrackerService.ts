import { ISiteAdapter } from "../../common/adapters/ISiteAdapter.ts";
import { VideoController } from "../core/videoController.ts";

export interface TrackedCue {
  text: string;
  startMs: number;
  endMs: number;
}

interface SequenceEntry {
  text: string;
  startMs: number;
  endMs: number | null;
}

/**
 * segment-recording task 1.1/1.2: the extension's subtitle adapters only
 * ever expose a selector for the DOM a caption line lives in — nothing in
 * the codebase tracks WHEN a cue started or ended, because nothing before
 * this change needed to. YouTube (and every other supported site) renders
 * its own captions as a plain overlay, not a native <track>, so there is no
 * `video.textTracks` cue list to read.
 *
 * This service is the one new source of that timing: it watches the
 * caption DOM and timestamps every change against the video's own clock.
 * A cue's END — and its NEXT neighbour — can only be known once the cue
 * has actually finished displaying, so `getActiveSpan()` is honest about
 * when an end time is still an estimate, and `getNeighbours()` returns
 * `next: null` until the following cue has actually been observed. (A true
 * look-ahead would require fetching a site's full transcript up front —
 * out of scope here; see the implementation report.)
 */
export class CueTrackerService {
  private observer: MutationObserver | null = null;
  // Ordered: oldest first, current cue (endMs possibly still null) last.
  private sequence: SequenceEntry[] = [];
  private readonly maxHistory = 20;
  // T-08/T-09 fix: a seek (the operator scrubbing, or `add next`/`add prev`
  // themselves seeking during a take) moves the video clock far more — or
  // far less — than real time could explain between two samples. Cues
  // recorded on the far side of a seek are not temporally adjacent to
  // whatever plays after it, so bridging them as "prev"/"next" produced the
  // reported +67.8s jump. Any jump bigger than this tolerance drops the
  // history instead of trusting it across the discontinuity.
  private readonly seekJumpToleranceMs = 2000;
  private lastSampleVideoMs: number | null = null;
  private lastSampleWallMs: number | null = null;

  constructor(
    private readonly siteAdapter: ISiteAdapter,
    private readonly videoController: VideoController,
  ) {}

  public start(): void {
    if (this.observer) return;
    this.observer = new MutationObserver(() => this.sample());
    this.observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    this.sample();
  }

  public dispose(): void {
    this.observer?.disconnect();
    this.observer = null;
    this.sequence = [];
    this.lastSampleVideoMs = null;
    this.lastSampleWallMs = null;
  }

  private readVisibleCueText(): string {
    const segments = document.querySelectorAll(this.siteAdapter.captionSegmentSelector);
    return Array.from(segments)
      .map((segment) => segment.textContent?.trim() ?? "")
      .filter(Boolean)
      .join(" ");
  }

  private sample(): void {
    const nowMs = this.videoController.currentTimeMs;
    if (nowMs == null) return;

    const wallMs = Date.now();
    if (this.lastSampleVideoMs != null && this.lastSampleWallMs != null) {
      const videoDeltaMs = nowMs - this.lastSampleVideoMs;
      const wallDeltaMs = wallMs - this.lastSampleWallMs;
      // Normal playback advances video time by roughly wall-clock time (0 if
      // paused). A seek — forward or backward — breaks that relationship.
      // Treat the history as stale rather than stitch a "neighbour" across
      // content that was never actually adjacent.
      if (Math.abs(videoDeltaMs - wallDeltaMs) > this.seekJumpToleranceMs) {
        this.sequence = [];
      }
    }
    this.lastSampleVideoMs = nowMs;
    this.lastSampleWallMs = wallMs;

    const text = this.readVisibleCueText();
    const current = this.sequence[this.sequence.length - 1] ?? null;

    if (current && current.text === text) return; // unchanged, nothing to record
    if (current && current.endMs == null) {
      current.endMs = nowMs;
    }
    if (text) {
      this.sequence.push({ text, startMs: nowMs, endMs: null });
      if (this.sequence.length > this.maxHistory) this.sequence.shift();
    }
  }

  /**
   * The best-known span for whatever cue is on screen right now, seeded
   * from the moment it appeared. `exact: false` means the cue has not
   * disappeared yet, so `endMs` is estimated from recently-observed cue
   * durations (or a conservative default) rather than read directly.
   */
  public getActiveSpan(): { text: string; startMs: number; endMs: number; exact: boolean } | null {
    this.sample();
    const current = this.sequence[this.sequence.length - 1];
    if (!current) return null;
    if (current.endMs != null) {
      return { text: current.text, startMs: current.startMs, endMs: current.endMs, exact: true };
    }
    const recentDurations = this.sequence
      .slice(0, -1)
      .slice(-5)
      .map((c) => (c.endMs ?? c.startMs) - c.startMs)
      .filter((d) => d > 0);
    const estimate = recentDurations.length
      ? recentDurations.reduce((a, b) => a + b, 0) / recentDurations.length
      : 2500;
    return { text: current.text, startMs: current.startMs, endMs: current.startMs + estimate, exact: false };
  }

  /**
   * Previous/next cue relative to the cue that started at `startMs`. `next`
   * is `null` until that cue has actually been observed — see class doc.
   */
  public getNeighbours(startMs: number): { prev: TrackedCue | null; next: TrackedCue | null } {
    const idx = this.sequence.findIndex((c) => c.startMs === startMs);
    if (idx === -1) return { prev: null, next: null };
    const current = this.sequence[idx];
    const prevRaw = idx > 0 ? this.sequence[idx - 1] : null;
    const nextRaw = idx < this.sequence.length - 1 ? this.sequence[idx + 1] : null;
    const toTracked = (c: SequenceEntry | null): TrackedCue | null =>
      c && c.endMs != null ? { text: c.text, startMs: c.startMs, endMs: c.endMs } : null;
    // T-08/T-09 fix: a neighbour is only trustworthy if it is actually
    // adjacent in time to the current cue — "prev" must end at or before
    // the current cue starts, "next" must start at or after the current
    // cue ends. Anything else is a stale/mismatched record (e.g. a seek the
    // discontinuity guard in `sample()` didn't catch) and must never be
    // surfaced — this is what made `add prev` able to invert in < out.
    const prev = toTracked(prevRaw);
    const next = toTracked(nextRaw);
    const validPrev = prev && prev.endMs <= current.startMs ? prev : null;
    const validNext = next && current.endMs != null && next.startMs >= current.endMs ? next : null;
    return { prev: validPrev, next: validNext };
  }
}
