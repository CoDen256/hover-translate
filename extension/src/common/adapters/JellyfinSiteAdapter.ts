import { ISiteAdapter } from "./ISiteAdapter.ts";

/**
 * Jellyfin's own web client, self-hosted.
 *
 * REQUIRES the user to set Settings -> Subtitles -> Subtitle styling to
 * "Custom". On the default "Auto", Chromium takes the browser-native
 * rendering path and the cues live in the <video> element's shadow DOM,
 * where no DOM adapter can reach them. The subtitles still look perfectly
 * normal on screen, so the failure mode is invisible — if hover translation
 * stops working on Jellyfin, check that setting first. It is stored per
 * browser profile (localStorage), not on the server, so it resets on a new
 * profile or after clearing site data.
 *
 * ALSO REQUIRES the server to run a jellyfin-web carrying the
 * "subtitle-no-redundant-rerender" patch. Stock jellyfin-web re-assigns
 * innerHTML on the subtitle element on every `timeupdate` (~4x/second) even
 * when the cue has not changed, which destroys the word spans faster than
 * they can be used. Measured on stock 10.11.11: 35 rewrites per 2 cue
 * changes, spans gone within 400ms. With the patch it is exactly 1:1.
 *
 * .ass/.ssa tracks are drawn to a <canvas> by libass BEFORE the styling
 * setting is consulted, so no setting makes them readable — the server-side
 * pipeline extracts those to .srt sidecars instead. Pick the sidecar track.
 */
export class JellyfinSiteAdapter implements ISiteAdapter {
  readonly name = "Jellyfin";

  readonly captionContainerSelector = ".videoSubtitles";
  // Jellyfin writes the cue straight into .videoSubtitlesInner, so the text
  // nodes we split are its direct children — window and segment are the same
  // element here.
  readonly captionWindowSelector = ".videoSubtitlesInner";
  readonly captionSegmentSelector = ".videoSubtitlesInner";

  // Delegation is required, for two reasons.
  //
  // 1. .videoSubtitlesInner is created once, when playback starts, and then
  //    reused. MutationObserverService only attaches its window-level
  //    pointerenter/pointerleave listeners to nodes it sees being ADDED, and
  //    by the time the observer finds the container the inner div already
  //    exists — so those listeners would never attach and auto-pause would
  //    silently never fire.
  // 2. The player OSD (z-index: 1000) overlaps the subtitle strip at the
  //    bottom of the screen and wins elementFromPoint there.
  //
  // Delegated hovering scans the whole elementsFromPoint() stack on every
  // pointermove and drives pause/resume itself, which sidesteps both.
  readonly usePointerDelegation = true;

  readonly styles = `
    /* Lift the caption above the OSD (z-index: 1000) so pointer events in the
       overlap zone reach the words rather than the transport controls. */
    .videoSubtitles {
      z-index: 1001 !important;
      pointer-events: none;
    }
    /* Only the text box itself should be interactive — leaving the outer
       fixed-position strip click-through keeps the rest of the player usable. */
    .videoSubtitlesInner {
      pointer-events: auto !important;
    }
  `;

  isMatch(): boolean {
    // Self-hosted, so the hostname is whatever the user chose. This meta tag
    // is emitted by jellyfin-web's index.html and survives SPA navigation.
    return !!document.querySelector("meta[name=\"application-name\"][content=\"Jellyfin\"]");
  }

  getBoundingContainer(): Element | null {
    return (
      document.querySelector(".videoPlayerContainer") ??
      document.querySelector("video")
    );
  }

  getStyleReferenceElement(): HTMLElement | null {
    return document.querySelector<HTMLElement>(".videoSubtitlesInner");
  }

  getVideoId(): string | null {
    // Jellyfin's player route carries the item id, e.g. #/video?id=<guid>
    return new URLSearchParams(location.hash.split("?")[1] ?? "").get("id");
  }
}
