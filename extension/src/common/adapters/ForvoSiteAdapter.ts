import { ISiteAdapter } from "./ISiteAdapter.ts";
import { ToastService } from "../../content/services/toastService.ts";

/**
 * smia-api-realignment SA6: forvo.com has no subtitles — every
 * `ISiteAdapter` caption selector below is a deliberate non-match, so the
 * rest of the content graph (subtitle translation, auto-pause, capture)
 * simply finds nothing on this page and stays inert. What this adapter
 * actually does lives entirely in `attachAudioLinkCapture`, called directly
 * from content.ts rather than through the `ISiteAdapter` contract — nothing
 * else needs it, and every other adapter would have to grow an unused
 * optional method for one site's one feature.
 *
 * Why this doesn't parse Forvo's row markup: "cannot be determined" is
 * explicitly part of the spec (forvo-audio-link) because a third-party
 * page's markup is outside our control and will change. Instead of reading
 * which recording was clicked off the DOM, this listens for the <audio>
 * element Forvo itself must create for playback to work at all, and
 * correlates it to the most recent click within a short window — so the
 * address copied is the one actually clicked (SA-27/SA-28) without this
 * adapter knowing one thing about how a Forvo row is built.
 */
export class ForvoSiteAdapter implements ISiteAdapter {
  readonly name = "Forvo";

  // Never matches anything on forvo.com — there are no captions here.
  readonly captionContainerSelector = ".ht-forvo-no-captions";
  readonly captionWindowSelector = ".ht-forvo-no-captions";
  readonly captionSegmentSelector = ".ht-forvo-no-captions";

  isMatch(): boolean {
    return /(^|\.)forvo\.com$/.test(window.location.hostname);
  }

  getBoundingContainer(): Element | null {
    return document.body;
  }

  /**
   * Wires the click/play correlation described above. Returns a disposer;
   * the caller (content.ts) removes it on teardown like every other
   * per-graph listener.
   */
  public attachAudioLinkCapture(toastService: ToastService): () => void {
    let lastClickAt = 0;
    // Generous enough that a slow connection's `<audio>` 'play' event still
    // lands inside the window, tight enough that an unrelated later click
    // can't attach itself to a stale timestamp.
    const CLICK_CORRELATION_MS = 4000;

    const onClickCapture = () => {
      lastClickAt = Date.now();
    };

    const onPlay = (event: Event) => {
      if (Date.now() - lastClickAt > CLICK_CORRELATION_MS) return;
      // One click can only ever correlate to one 'play' — consuming the
      // timestamp here stops an unrelated LATER play (e.g. a second
      // recording starting after the first finishes) from being mistaken
      // for the one the operator actually clicked.
      lastClickAt = 0;

      const media = event.target as HTMLMediaElement | null;
      const url = media?.currentSrc || media?.src;
      if (!url) {
        toastService.show("hover-translate", "Could not determine this recording's audio address.", true);
        return;
      }

      navigator.clipboard.writeText(url).then(
        () => toastService.show("hover-translate", "Audio address copied."),
        () => toastService.show("hover-translate", "Could not copy the audio address.", true),
      );
    };

    // Capture phase: a <audio>/<video> element's 'play' event does not
    // bubble, but a capturing listener on an ancestor still sees it on the
    // way down to the target, which is what lets one document-level
    // listener catch playback from a player Forvo builds fresh per click.
    document.addEventListener("click", onClickCapture, true);
    document.addEventListener("play", onPlay, true);

    return () => {
      document.removeEventListener("click", onClickCapture, true);
      document.removeEventListener("play", onPlay, true);
    };
  }
}
