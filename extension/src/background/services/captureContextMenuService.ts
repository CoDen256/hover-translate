// Right-click "Capture selection" entry, as an additional (not
// replacement) way to trigger the same capture the Alt+Shift+C shortcut
// does. On video sites the shortcut stays the more reliable path (a
// player's own context menu can intercept right-click before this one
// ever gets a chance to appear) — this is for everywhere else, where a
// context menu is the more discoverable option.
const MENU_ID = "hover-translate-capture-selection";

export class CaptureContextMenuService {
  constructor() {
    // Context menus are reset once, centrally, in background.ts before any
    // service constructs (a per-service removeAll() here would race
    // recordingPillCommandService's own item on the shared menu tree).
    chrome.contextMenus.create({
      id: MENU_ID,
      title: "Capture selection to stabbur…",
      contexts: ["selection", "page"],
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
