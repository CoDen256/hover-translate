// Thin wrapper over chrome.notifications — the one place that shows an OS
// toast, so keyboard-shortcut-triggered actions (capture, record, keep)
// have *some* unambiguous feedback regardless of which tab/page is active.
export class NotificationService {
  public show(title: string, message: string): void {
    chrome.notifications.create({
      type: "basic",
      iconUrl: "assets/icons/logo-128.png",
      title,
      message,
    });
  }
}
