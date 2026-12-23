import { state } from "../state/stateManager.ts";
import { ISiteAdapter } from "../../common/adapters/ISiteAdapter.ts";

export interface PlaybackState {
  currentTimeSeconds: number;
  paused: boolean;
  playbackRate: number;
  src: string;
}

export class VideoController {
  constructor(private readonly siteAdapter?: ISiteAdapter) {}

  private userPausedVideo = false;
  private wasPausedByScript = false;
  private replayGuard: (() => void) | null = null;
  private seekingUntil = 0;
  private spanMarkEl: HTMLElement | null = null;
  // While a take is being recorded, hovering a caption must not auto-pause.
  private takeActive = false;

  public handleVideoPause = () => {
    if (this.takeActive || !state.settings.autoPause) return;
    if (Date.now() < this.seekingUntil) return;

    const video = this.getVideoElement();
    if (!video) return;

    this.userPausedVideo = video.paused;
    if (!this.userPausedVideo) {
      video.pause();
      this.wasPausedByScript = true;

      // Some sites (e.g. Cineby) call video.play() when the cursor leaves their
      // controls, which races with our pause. Re-pause whenever play fires while
      // the cursor is still in the subtitle area.
      if (!this.replayGuard) {
        this.replayGuard = () => {
          if (this.wasPausedByScript) {
            video.pause();
          }
        };
        video.addEventListener("play", this.replayGuard);
      }
    }
  };

  public handleVideoPlay = () => {
    if (!state.settings.autoPause) return;

    const video = this.getVideoElement();
    if (!video) return;

    this.removeReplayGuard(video);

    if (this.wasPausedByScript) {
      video.play();
      this.wasPausedByScript = false;
    }
  };

  public seekBack(seconds: number): void {
    const video = this.getVideoElement();
    if (!video) return;
    this.removeReplayGuard(video);
    this.wasPausedByScript = false;
    // Suppress handleVideoPause for 1s so a subtitle DOM re-enter after the seek
    // doesn't immediately re-pause the video.
    this.seekingUntil = Date.now() + 1000;
    video.currentTime = Math.max(0, video.currentTime - seconds);
    video.play();
  }

  /** Absolute seek, in seconds — segment-recording 1.3. */
  public seekTo(seconds: number): void {
    const video = this.getVideoElement();
    if (!video) return;
    this.removeReplayGuard(video);
    this.wasPausedByScript = false;
    this.seekingUntil = Date.now() + 1000;
    video.currentTime = Math.max(0, seconds);
  }

  /** Best-effort play, swallowing an autoplay refusal — the caller decides
   *  what a refusal means for its own flow. */
  public async play(): Promise<void> {
    const video = this.getVideoElement();
    if (!video) return;
    try {
      await video.play();
    } catch {
      /* autoplay refused — nothing more this controller can do */
    }
  }

  public hasVideo(): boolean {
    return this.getVideoElement() != null;
  }

  /**
   * Reads the player's position and play state, to be handed back to
   * `restorePlaybackState` later. segment-recording S4: read before the
   * seek, restore on every exit path.
   */
  public capturePlaybackState(): PlaybackState | null {
    const video = this.getVideoElement();
    if (!video) return null;
    return {
      currentTimeSeconds: video.currentTime,
      paused: video.paused,
      playbackRate: video.playbackRate,
      src: video.currentSrc,
    };
  }

  /**
   * Parks the player at the start of a take: paused, at normal speed, with
   * the frame there loaded — so playing it starts at once rather than after
   * an unknown wait for the network.
   */
  public async beginTake(seconds: number): Promise<void> {
    const video = this.getVideoElement();
    if (!video) throw new Error("there is no video on this page");
    this.takeActive = true;
    this.removeReplayGuard(video);
    this.wasPausedByScript = false;
    video.pause();
    video.playbackRate = 1;
    video.currentTime = Math.max(0, seconds);
    const deadline = Date.now() + 10_000;
    while (video.seeking || video.readyState < HTMLMediaElement.HAVE_FUTURE_DATA) {
      if (Date.now() > deadline) throw new Error("the video did not load at that position");
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
  }

  public pause(): void {
    this.getVideoElement()?.pause();
  }

  public endTake(): void {
    this.takeActive = false;
  }

  public get playbackRate(): number {
    return this.getVideoElement()?.playbackRate ?? 1;
  }

  /** What a running take needs to watch, or null with no <video>. */
  public get playback(): { timeMs: number; paused: boolean; ended: boolean; rate: number; src: string } | null {
    const video = this.getVideoElement();
    return video && {
      timeMs: video.currentTime * 1000,
      paused: video.paused,
      ended: video.ended,
      rate: video.playbackRate,
      src: video.currentSrc,
    };
  }

  /** Puts back only the speed, for a take configured to stay where it ended. */
  public restorePlaybackRate(saved: PlaybackState): void {
    const video = this.getVideoElement();
    if (!video || video.currentSrc !== saved.src) return;
    video.pause();
    video.playbackRate = saved.playbackRate;
  }

  /** Returns false when the page has moved on to another video, whose
   *  position is not ours to set. */
  public async restorePlaybackState(saved: PlaybackState): Promise<boolean> {
    const video = this.getVideoElement();
    if (!video || video.currentSrc !== saved.src) return false;
    video.playbackRate = saved.playbackRate;
    this.removeReplayGuard(video);
    this.seekingUntil = Date.now() + 1000;
    video.currentTime = saved.currentTimeSeconds;
    if (saved.paused) {
      video.pause();
    } else {
      // Not awaited: with the network gone it may never settle.
      this.play();
    }
    return true;
  }

  private removeReplayGuard(video: HTMLVideoElement): void {
    if (this.replayGuard) {
      video.removeEventListener("play", this.replayGuard);
      this.replayGuard = null;
    }
  }

  private getVideoElement(): HTMLVideoElement | null {
    // Adapters opt in only when a plain document query can't find the video
    // (e.g. a player that hides it inside an open shadow root).
    return (
      this.siteAdapter?.getVideoElement?.() ?? document.querySelector("video")
    );
  }

  /** Current playback position in milliseconds, or null with no <video>. */
  public get currentTimeMs(): number | null {
    const video = this.getVideoElement();
    return video ? Math.round(video.currentTime * 1000) : null;
  }

  /**
   * segment-recording 3.3: marks the span on the page's own scrub bar, so
   * the surface and the page agree on what is about to happen — the same
   * `[in, out]` value rendered a fourth time, never a second source of
   * truth. Prefers YouTube's own progress-bar element when present (the
   * mockup's target site); falls back to a strip along the video's own
   * bottom edge elsewhere, since every site this runs on has a <video>.
   */
  public markSpan(startMs: number, endMs: number): void {
    const video = this.getVideoElement();
    if (!video || !video.duration || !isFinite(video.duration)) return;
    this.clearSpanMark();

    const bar = document.querySelector<HTMLElement>(".ytp-progress-bar");
    const target = bar ?? video;
    const rect = target.getBoundingClientRect();
    const durationMs = video.duration * 1000;

    const mark = document.createElement("div");
    mark.setAttribute("data-ht-segment-mark", "");
    Object.assign(mark.style, {
      position: "fixed",
      zIndex: "2147483646",
      pointerEvents: "none",
      top: `${bar ? rect.top : rect.bottom - 4}px`,
      height: bar ? `${Math.max(3, rect.height)}px` : "4px",
      left: `${rect.left + (startMs / durationMs) * rect.width}px`,
      width: `${Math.max(2, ((endMs - startMs) / durationMs) * rect.width)}px`,
      background: "rgba(143,210,238,0.35)",
      boxShadow: "inset 0 0 0 1px rgba(88,195,217,0.85)",
      borderRadius: "2px",
    } satisfies Partial<CSSStyleDeclaration>);
    // T-03 fix: appending unconditionally to `document.body` put the mark
    // nowhere the operator could see it whenever the player was in
    // fullscreen — a fullscreen element (and the video almost always is one
    // on YouTube) is promoted to the browser's top layer, which renders
    // above the rest of the document regardless of z-index, so a marker
    // left in `document.body` sat hidden underneath it. The capture
    // surface itself already uses this same fallback (see `open()`); the
    // mark must follow it so the two are never in different layers.
    const container = document.fullscreenElement ?? document.body;
    container.appendChild(mark);
    this.spanMarkEl = mark;
  }

  public clearSpanMark(): void {
    this.spanMarkEl?.remove();
    this.spanMarkEl = null;
  }

  public dispose(): void {
    this.clearSpanMark();
    const video = this.getVideoElement();
    if (video) {
      this.removeReplayGuard(video);
      if (this.wasPausedByScript) {
        video.play();
        this.wasPausedByScript = false;
      }
    }
  }
}