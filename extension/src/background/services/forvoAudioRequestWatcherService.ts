// capture-reliability item 14, task 4.1/4.2 finding: on forvo.com no
// `<audio>` element, `play` event, `fetch`, or `XMLHttpRequest` call is ever
// observable from a content script when a pronunciation is clicked, even
// though a real network request for the mp3 fires (confirmed live against
// forvo.com/word/uvanlig — 206 Partial Content). Whatever issues that
// request is invisible to every page-level and content-script-level
// interception point. `chrome.webRequest` sees it anyway, because it
// observes the network layer directly rather than page JS.
//
// This is read-only observation — no `webRequestBlocking`, nothing is
// modified or delayed — relayed to the originating tab so
// `ForvoSiteAdapter`'s existing click-timestamp correlation (now keyed off
// this message instead of a `play` event) can still answer "which row was
// this" without this service knowing anything about Forvo's markup.
const FORVO_AUDIO_URL_PATTERN = /^https?:\/\/([a-z0-9-]+\.)*forvo\.com\/audios\/mp3\//i;

export class ForvoAudioRequestWatcherService {
  constructor() {
    // Scoped to the audio path itself at the native filter level, so Chrome
    // only invokes this listener for matching requests — not for every
    // request forvo.com's pages make (images, JSON, CSS, …).
    chrome.webRequest.onBeforeRequest.addListener(
      this.handleRequest,
      { urls: ["*://*.forvo.com/audios/mp3/*"] },
    );
  }

  private handleRequest = (details: chrome.webRequest.WebRequestBodyDetails): void => {
    if (details.tabId < 0) return;
    if (!FORVO_AUDIO_URL_PATTERN.test(details.url)) return;
    chrome.tabs.sendMessage(details.tabId, {
      action: "forvoAudioUrlDetected",
      url: details.url,
    }).catch(() => {
      /* no content script in this tab — ignore */
    });
  };
}
