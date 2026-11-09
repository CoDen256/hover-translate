// Sends an on-page toast (ToastService, content script) to the active
// tab — the one place feedback for keyboard-shortcut/context-menu-
// triggered actions (capture, record start/stop) gets shown. Not an OS
// notification: those are easy to miss/dismiss and don't read as "this
// happened on this page."
export class NotificationService {
  public async show(title: string, message: string, isError = false): Promise<void> {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) return;

    chrome.tabs.sendMessage(tab.id, { action: "showToast", title, message, isError }).catch(() => {
      /* no content script in this tab (e.g. chrome:// pages) — ignore */
    });
  }
}
