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
    const prevRaw = idx > 0 ? this.sequence[idx - 1] : null;
    const nextRaw = idx < this.sequence.length - 1 ? this.sequence[idx + 1] : null;
    const toTracked = (c: SequenceEntry | null): TrackedCue | null =>
      c && c.endMs != null ? { text: c.text, startMs: c.startMs, endMs: c.endMs } : null;
    return { prev: toTracked(prevRaw), next: toTracked(nextRaw) };
  }
}
