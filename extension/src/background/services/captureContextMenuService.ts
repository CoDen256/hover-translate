// Right-click "Capture selection" entry, as an additional (not
// replacement) way to trigger the same capture the Alt+Shift+C shortcut
// does. On video sites the shortcut stays the more reliable path (a
// player's own context menu can intercept right-click before this one
// ever gets a chance to appear) — this is for everywhere else, where a
// context menu is the more discoverable option.
const MENU_ID = "hover-translate-capture-selection";

export class CaptureContextMenuService {
  constructor() {
    // The service worker can restart and re-run this constructor multiple
    // times per session; removeAll() first avoids a duplicate-id error on
    // every restart after the first.
    chrome.contextMenus.removeAll(() => {
      chrome.contextMenus.create({
        id: MENU_ID,
        title: "Capture selection to stabbur…",
        contexts: ["selection", "page"],
      });
    });
    chrome.contextMenus.onClicked.addListener(this.handleClick);
  }

  private handleClick = (info: chrome.contextMenus.OnClickData, tab?: chrome.tabs.Tab): void => {
    if (info.menuItemId !== MENU_ID || !tab?.id) return;
    chrome.tabs.sendMessage(tab.id, { action: "captureSelection" }).catch(() => {
      /* no content script in this tab — ignore */
    });
  };
}
