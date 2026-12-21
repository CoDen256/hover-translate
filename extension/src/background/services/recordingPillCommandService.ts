// Alt+Shift+R stopped starting/stopping a recording (design D6 of
// capture-and-tooltip-ux) — it now only toggles the content-script pill's
// visibility. The pill itself drives start/stop against
// TabAudioRecorderService.
//
// capture-reliability C3: this service no longer contributes a context-menu
// item. Chrome renders a single contributed item flat at top level but
// auto-groups two or more under a submenu named after the extension — with
// this item gone, captureContextMenuService's item is the only one left, so
// it renders flat. The capability is unchanged: Alt+Shift+R still toggles
// the pill.
export class RecordingPillCommandService {
  constructor() {
    chrome.commands.onCommand.addListener(this.handleCommand);
  }

  private handleCommand = async (command: string): Promise<void> => {
    if (command !== "toggle-tab-recording") return;
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) return;
    chrome.tabs.sendMessage(tab.id, { action: "toggleRecordingPill" }).catch(() => {
      /* no content script in this tab (e.g. chrome:// pages) — ignore */
    });
  };
}
