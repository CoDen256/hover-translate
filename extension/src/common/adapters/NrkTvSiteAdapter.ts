import { ISiteAdapter } from "./ISiteAdapter.ts";

export class NrkTvSiteAdapter implements ISiteAdapter {
  readonly name = "NRK TV";

  readonly captionContainerSelector = "tv-player-subtitles";
  readonly captionWindowSelector = "tv-player-subtitles > div";
  readonly captionSegmentSelector = ".tv-player-subtitle-text";

  // tv-player-controls' overlay (scrubber, index points, nav bar) physically
  // overlaps the caption zone and always wins elementFromPoint, even with
  // pointer-events forced to auto on the caption span. Only a handler that
  // scans the full elementsFromPoint() stack (not just the top hit) can see
  // the caption at all.
  readonly usePointerDelegation = true;

  // `!important` is required, not stylistic. NRK puts a `pointer-events-none`
  // utility CLASS on the caption window div, which outranks a bare
  // `tv-player-subtitles > div` type-selector rule (0,1,0 beats 0,0,2) — so
  // without it the window override is silently inert, and the window-level
  // pointerenter/pointerleave (video pause/resume) and wheel (scroll-to-
  // replay) listeners MutationObserverService attaches there never fire.
  // Netflix's adapter, the other delegated site, already uses `!important`
  // for the same reason; Cineby gets away without it only because nothing
  // competes there.
  readonly styles = `
    tv-player-subtitles > div,
    .tv-player-subtitle-text {
      pointer-events: auto !important;
    }
  `;

  isMatch(): boolean {
    return /tv\.nrk\.no/.test(window.location.hostname);
  }

  getBoundingContainer(): Element | null {
    return document.querySelector("tv-player");
  }

  getStyleReferenceElement(): HTMLElement | null {
    return document.querySelector<HTMLElement>(this.captionSegmentSelector);
  }

  getVideoId(): string | null {
    const src = document.querySelector("tv-player")?.getAttribute("src");
    return src?.match(/nrk:program:(.+)/)?.[1] ?? null;
  }
}
