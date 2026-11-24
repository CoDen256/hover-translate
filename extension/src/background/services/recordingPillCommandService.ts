// Alt+Shift+R stopped starting/stopping a recording (design D6 of
// capture-and-tooltip-ux) — it now only toggles the content-script pill's
// visibility, the same as the context-menu item below. The pill itself
// drives start/stop against TabAudioRecorderService.
const MENU_ID = "hover-translate-toggle-recording-pill";

export class RecordingPillCommandService {
  constructor() {
    chrome.commands.onCommand.addListener(this.handleCommand);

    // Context menus are reset once, centrally, in background.ts before any
    // service constructs — calling removeAll() here too would race it and
    // could wipe out another service's item (captureContextMenuService hits
    // the same shared menu tree).
    chrome.contextMenus.create({
      id: MENU_ID,
      title: "Show/hide recording control",
      contexts: ["page", "selection"],
    });
    chrome.contextMenus.onClicked.addListener(this.handleMenuClick);
  }

  private handleCommand = async (command: string): Promise<void> => {
    if (command !== "toggle-tab-recording") return;
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) return;
    chrome.tabs.sendMessage(tab.id, { action: "toggleRecordingPill" }).catch(() => {
      /* no content script in this tab (e.g. chrome:// pages) — ignore */
    });
  };

  private handleMenuClick = (info: chrome.contextMenus.OnClickData, tab?: chrome.tabs.Tab): void => {
    if (info.menuItemId !== MENU_ID || !tab?.id) return;
    chrome.tabs.sendMessage(tab.id, { action: "toggleRecordingPill" }).catch(() => {
      /* no content script in this tab — ignore */
    });
  };
}
