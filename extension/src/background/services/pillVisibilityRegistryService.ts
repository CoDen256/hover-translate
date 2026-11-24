// Tracks which tabs currently show the recording pill, so a tab can check
// "is any OTHER tab's pill still visible" before it hides its own — the
// one piece of cross-tab bookkeeping design D11/A15 actually needs: hiding
// the only visible pill while its tab is recording must stop+save rather
// than leave a recording running with nothing on screen anywhere.
//
// In-memory only. A service-worker restart clears it, which just means the
// next hide decision is conservative (treated as "no other tab visible" —
// see content/services/recordingPillService.ts) rather than unsafe.
export class PillVisibilityRegistryService {
  private readonly visibleTabIds = new Set<number>();

  constructor() {
    chrome.runtime.onMessage.addListener(this.handleMessage);
    chrome.tabs.onRemoved.addListener((tabId) => this.visibleTabIds.delete(tabId));
  }

  private handleMessage = (
    message: { action?: string; visible?: boolean },
    sender: chrome.runtime.MessageSender,
    sendResponse: (response?: unknown) => void,
  ): boolean | undefined => {
    if (message?.action === "reportPillVisibility" && sender.tab?.id !== undefined) {
      if (message.visible) {
        this.visibleTabIds.add(sender.tab.id);
      } else {
        this.visibleTabIds.delete(sender.tab.id);
      }
      return undefined;
    }

    if (message?.action === "isAnyOtherTabPillVisible") {
      const callerId = sender.tab?.id;
      const anyOther = Array.from(this.visibleTabIds).some((id) => id !== callerId);
      sendResponse({ anyOther });
      return true;
    }

    return undefined;
  };
}
