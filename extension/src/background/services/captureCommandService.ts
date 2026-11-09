// Routes the "capture-selection" keyboard shortcut (manifest `commands`) to
// the active tab's content script. Chosen over `contextMenus` (task 11.1):
// video sites (YouTube/Netflix/Cineby) commonly intercept right-click with
// their own player context menu, so a context-menu entry would be
// unreliable to even appear; a global shortcut works regardless of which
// element currently has focus or handles contextmenu events.
export class CaptureCommandService {
  constructor() {
    chrome.commands.onCommand.addListener(this.handleCommand);
  }

  private handleCommand = async (command: string): Promise<void> => {
    if (command !== "capture-selection") return;

    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) return;

    chrome.tabs.sendMessage(tab.id, { action: "captureSelection" }).catch(() => {
      /* no content script in this tab (e.g. chrome:// pages) — ignore */
    });
  };
}
