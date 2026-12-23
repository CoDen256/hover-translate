import { ISiteAdapter } from "../../common/adapters/ISiteAdapter.ts";
import { VideoController } from "../core/videoController.ts";

export interface TrackedCue {
  text: string;
  startMs: number;
  endMs: number;
}

interface CueRecord {
  text: string;
  startMs: number;
  /** Null until the cue has been seen to disappear. */
  endMs: number | null;
  /** First seen mid-cue (after a seek), so its true start is earlier. */
  partial: boolean;
  /** The cues actually seen playing straight before and after this one. */
  prev: CueRecord | null;
  next: CueRecord | null;
}

const MAX_HISTORY = 200;
/** Slack between the player's clock and the caption DOM's updates. */
const MATCH_SLACK_MS = 700;
const SEEK_TOLERANCE_MS = 2000;
const SEEK_SETTLE_MS = 250;
const JITTER_MS = 100;

/**
 * No supported site exposes caption timing (they draw captions as a plain
 * overlay, not a native <track>), so this watches the caption DOM and stamps
 * every change with the video's own clock.
 *
 * A cue's end, and the cue after it, are only known once they have played.
 * What has been observed is remembered across seeks: go back over a line
 * already watched and its exact end and both its neighbours are known.
 */
export class CueTrackerService {
  private observer: MutationObserver | null = null;
  private history: CueRecord[] = [];
  /** The cue on screen, or the one that last left it. */
  private current: CueRecord | null = null;
  private lastSample: { videoMs: number; wallMs: number } | null = null;
  private seeked = false;
  private seekedToMs: number | null = null;
  private seekTimer: ReturnType<typeof setTimeout> | null = null;
  private visible = false;

  constructor(
    private readonly siteAdapter: ISiteAdapter,
    private readonly videoController: VideoController,
  ) {}

  // Media events don't bubble, but they are seen in the capture phase. After
  // a seek the old caption stays up until the page redraws it, so nothing is
  // read until that has settled — it would be filed under the new position.
  private readonly onSeek = () => {
    this.seeked = true;
    this.seekedToMs = this.videoController.currentTimeMs;
    if (this.seekTimer) clearTimeout(this.seekTimer);
    this.seekTimer = setTimeout(() => {
      this.seekTimer = null;
      this.sample();
    }, SEEK_SETTLE_MS);
  };

  public start(): void {
    if (this.observer) return;
    this.observer = new MutationObserver(() => {
      if (!this.seekTimer) this.sample();
    });
    this.observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    document.addEventListener("seeking", this.onSeek, true);
    document.addEventListener("seeked", this.onSeek, true);
    this.sample();
  }

  public dispose(): void {
    this.observer?.disconnect();
    this.observer = null;
    document.removeEventListener("seeking", this.onSeek, true);
    document.removeEventListener("seeked", this.onSeek, true);
    if (this.seekTimer) clearTimeout(this.seekTimer);
    this.history = [];
    this.current = null;
    this.lastSample = null;
    this.seeked = false;
    this.visible = false;
  }

  private readVisibleCueText(): string {
    const segments = document.querySelectorAll(this.siteAdapter.captionSegmentSelector);
    return Array.from(segments)
      .map((segment) => segment.textContent?.trim() ?? "")
      .filter(Boolean)
      .join(" ");
  }

  /** Has the clock moved in a way playing (or pausing) cannot explain? A
   *  pause is NOT a jump: the video stands still while real time passes. */
  private jumped(videoMs: number, wallMs: number): boolean {
    if (this.seeked) return true;
    if (!this.lastSample) return false;
    const videoDelta = videoMs - this.lastSample.videoMs;
    const wallDelta = wallMs - this.lastSample.wallMs;
    const rate = this.videoController.playbackRate ?? 1;
    return videoDelta < -JITTER_MS || videoDelta > wallDelta * rate + SEEK_TOLERANCE_MS;
  }

  private sample(): void {
    const nowMs = this.videoController.currentTimeMs;
    if (nowMs == null) return;
    const wallMs = Date.now();
    const jumped = this.jumped(nowMs, wallMs);
    this.lastSample = { videoMs: nowMs, wallMs };
    const landedMs = this.seeked ? Math.min(this.seekedToMs ?? nowMs, nowMs) : nowMs;
    this.seeked = false;

    const text = this.readVisibleCueText();
    const onScreen = this.current;
    const wasVisible = this.visible;
    this.visible = text !== "";

    if (jumped) {
      // A cue cut off by a seek never showed its end; keep it only if an
      // earlier viewing did.
      if (onScreen && onScreen.endMs == null) this.forget(onScreen);
      this.current = text ? this.recognise(text, nowMs) ?? this.record(text, landedMs, true) : null;
      return;
    }

    if (onScreen && text && (onScreen.endMs == null || nowMs <= onScreen.endMs + MATCH_SLACK_MS)) {
      // Auto-generated captions type themselves out word by word — still
      // the same cue.
      if (wasVisible && (onScreen.text.startsWith(text) || text.startsWith(onScreen.text))) {
        if (text.length > onScreen.text.length) onScreen.text = text;
        return;
      }
      if (!wasVisible && text === onScreen.text && nowMs <= (onScreen.endMs ?? nowMs) + JITTER_MS) {
        // It only flickered: it has not ended after all.
        onScreen.endMs = null;
        return;
      }
    }
    // Bounds seen once are kept: each viewing times them a few ms apart.
    if (onScreen && onScreen.endMs == null) onScreen.endMs = nowMs;
    if (!text) return;

    const next = this.recognise(text, nowMs) ?? this.record(text, nowMs, false);
    if (next === onScreen) return;
    if (next.partial) {
      next.startMs = nowMs;
      next.partial = false;
    }
    if (onScreen) {
      onScreen.next = next;
      next.prev = onScreen;
    }
    this.current = next;
  }

  /** A cue already on record that covers this moment with this text. */
  private recognise(text: string, nowMs: number): CueRecord | null {
    return this.history.find((c) => (
      c.endMs != null
      && (c.text.startsWith(text) || text.startsWith(c.text))
      && nowMs >= c.startMs - (c.partial ? c.endMs - c.startMs + 5000 : MATCH_SLACK_MS)
      && nowMs <= c.endMs
    )) ?? null;
  }

  private record(text: string, startMs: number, partial: boolean): CueRecord {
    const cue: CueRecord = { text, startMs, endMs: null, partial, prev: null, next: null };
    this.history.push(cue);
    if (this.history.length > MAX_HISTORY) this.forget(this.history[0]);
    return cue;
  }

  private forget(cue: CueRecord): void {
    this.history = this.history.filter((c) => c !== cue);
    if (cue.prev) cue.prev.next = null;
    if (cue.next) cue.next.prev = null;
  }

  /**
   * The best-known span of the cue on screen. `exact: false` means part of
   * it is an estimate: it has not finished yet, or was joined midway.
   */
  public getActiveSpan(): { text: string; startMs: number; endMs: number; exact: boolean } | null {
    // Just after a seek the old caption is still up; no cue beats a wrong one.
    if (this.seekTimer) return null;
    this.sample();
    const cue = this.current;
    if (!cue) return null;
    if (cue.endMs != null) {
      return { text: cue.text, startMs: cue.startMs, endMs: cue.endMs, exact: !cue.partial };
    }
    const recentDurations = this.history
      .slice(-6)
      .flatMap((c) => (c.endMs != null && !c.partial && c.endMs > c.startMs ? c.endMs - c.startMs : []));
    const estimate = recentDurations.length
      ? recentDurations.reduce((a, b) => a + b, 0) / recentDurations.length
      : 2500;
    // Never an end that has already gone by.
    const endMs = Math.max(cue.startMs + estimate, this.videoController.currentTimeMs ?? 0);
    return { text: cue.text, startMs: cue.startMs, endMs, exact: false };
  }

  /** The cues seen playing either side of the one that starts at `startMs`;
   *  null for a side that has not been watched. */
  public getNeighbours(startMs: number): { prev: TrackedCue | null; next: TrackedCue | null } {
    const cue = this.history.find((c) => c.startMs === startMs);
    if (!cue) return { prev: null, next: null };
    const tracked = (c: CueRecord | null): TrackedCue | null =>
      c && c.endMs != null && !c.partial ? { text: c.text, startMs: c.startMs, endMs: c.endMs } : null;
    const prev = tracked(cue.prev);
    const next = tracked(cue.next);
    // Whatever was recorded, a neighbour never overlaps the cue itself (two
    // viewings can put the same boundary a few ms apart).
    return {
      prev: prev && prev.endMs <= cue.startMs + JITTER_MS ? prev : null,
      next: next && cue.endMs != null && next.startMs >= cue.endMs - JITTER_MS ? next : null,
    };
  }
}
