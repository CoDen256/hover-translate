import { ISiteAdapter } from "./ISiteAdapter.ts";

export interface ForvoAudioResolution {
  word: string;
  audioUrl: string | null;
  anchorRect: { left: number; right: number; top: number; bottom: number } | null;
}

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
 * capture-reliability task 4.1 finding: clicking a pronunciation produces a
 * real network request for the mp3 (confirmed live, 206 Partial Content),
 * but no `<audio>` element, `play` event, `fetch` or `XMLHttpRequest` call is
 * ever observable from this content script — whatever actually issues the
 * request is invisible to every in-page interception point. The mechanism
 * this adapter relied on before (a document-level capturing `play` listener)
 * never fires at all, so it has been replaced: the background script
 * observes the request via `chrome.webRequest` (which sees network traffic
 * regardless of what issued it) and relays the URL here via
 * `chrome.runtime.onMessage`. The click/timestamp correlation itself is
 * unchanged — it still answers "which row was this" without this adapter
 * reading Forvo's row markup to find out who the contributor is.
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

  private currentWord(): string {
    const match = /\/word\/([^/]+)/.exec(window.location.pathname);
    return match ? decodeURIComponent(match[1]).replace(/-/g, " ") : document.title;
  }

  /**
   * Wires the click/network-request correlation described above. Returns a
   * disposer; the caller (content.ts) removes it on teardown like every
   * other per-graph listener.
   */
  public attachAudioLinkCapture(onResolved: (resolution: ForvoAudioResolution) => void): () => void {
    let lastClickAt = 0;
    let lastAnchorRect: ForvoAudioResolution["anchorRect"] = null;
    let unresolvedTimer: ReturnType<typeof setTimeout> | null = null;
    // Generous enough that a slow connection's request still lands inside
    // the window, tight enough that an unrelated later click can't attach
    // itself to a stale timestamp. Known limitation, inherited from the
    // mechanism this replaced: a single timestamp/rect slot means clicking
    // a second row inside this window before the first row's request
    // arrives can attribute that request to the second row's position —
    // there is no per-row identity to correlate against instead, since this
    // adapter deliberately never reads Forvo's row markup.
    const CLICK_CORRELATION_MS = 4000;

    const onClickCapture = (event: MouseEvent) => {
      lastClickAt = Date.now();
      const target = event.target as HTMLElement | null;
      lastAnchorRect = target?.getBoundingClientRect() ?? null;

      // R-27: a click that never correlates to a request (the recording is
      // served from the browser's own cache and issues no fresh network
      // request, or the click landed on something that plays nothing)
      // still gets a surface — it says so rather than staying silent.
      if (unresolvedTimer) clearTimeout(unresolvedTimer);
      const thisClick = lastClickAt;
      unresolvedTimer = setTimeout(() => {
        if (lastClickAt !== thisClick) return;
        lastClickAt = 0;
        onResolved({ word: this.currentWord(), audioUrl: null, anchorRect: lastAnchorRect });
      }, CLICK_CORRELATION_MS);
    };

    const onMessage = (message: { action?: string; url?: string }): void => {
      if (message?.action !== "forvoAudioUrlDetected") return;
      if (Date.now() - lastClickAt > CLICK_CORRELATION_MS) return;
      // One click can only ever correlate to one resolution — consuming the
      // timestamp here stops an unrelated LATER request from being mistaken
      // for the one the operator actually clicked.
      if (unresolvedTimer) {
        clearTimeout(unresolvedTimer);
        unresolvedTimer = null;
      }
      lastClickAt = 0;
      onResolved({ word: this.currentWord(), audioUrl: message.url ?? null, anchorRect: lastAnchorRect });
    };

    document.addEventListener("click", onClickCapture, true);
    chrome.runtime.onMessage.addListener(onMessage);

    return () => {
      document.removeEventListener("click", onClickCapture, true);
      chrome.runtime.onMessage.removeListener(onMessage);
      if (unresolvedTimer) clearTimeout(unresolvedTimer);
    };
  }
}
