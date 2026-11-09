const TOAST_CLASS = "ht-toast";
const TOAST_CONTAINER_ID = "ht-toast-container";
const DISMISS_MS = 3500;

interface ToastMessage {
  action?: string;
  title?: string;
  message?: string;
  isError?: boolean;
}

// On-page feedback for actions triggered with no popup open (keyboard
// shortcut / context menu capture, record start/stop) — an OS notification
// is easy to miss or dismiss by accident and gives no sense of "this is
// the page it happened on." A small toast anchored to the page itself
// reads unambiguously as "that just happened here."
export class ToastService {
  constructor() {
    chrome.runtime.onMessage.addListener(this.handleMessage);
  }

  public dispose(): void {
    chrome.runtime.onMessage.removeListener(this.handleMessage);
  }

  private handleMessage = (message: ToastMessage): void => {
    if (message?.action === "showToast") {
      this.show(message.title ?? "", message.message ?? "", !!message.isError);
    }
  };

  private getContainer(): HTMLElement {
    let container = document.getElementById(TOAST_CONTAINER_ID);
    if (!container) {
      container = document.createElement("div");
      container.id = TOAST_CONTAINER_ID;
      (document.fullscreenElement ?? document.body).appendChild(container);
    }
    return container;
  }

  private show(title: string, message: string, isError: boolean): void {
    const container = this.getContainer();

    const toast = document.createElement("div");
    toast.className = `${TOAST_CLASS} ${isError ? `${TOAST_CLASS}-error` : ""}`;

    const titleEl = document.createElement("strong");
    titleEl.textContent = title;
    toast.appendChild(titleEl);

    if (message) {
      const messageEl = document.createElement("div");
      messageEl.textContent = message;
      toast.appendChild(messageEl);
    }

    container.appendChild(toast);

    // Next frame, so the CSS transition from the initial state actually animates in.
    requestAnimationFrame(() => toast.classList.add(`${TOAST_CLASS}-visible`));

    setTimeout(() => {
      toast.classList.remove(`${TOAST_CLASS}-visible`);
      setTimeout(() => toast.remove(), 300);
    }, DISMISS_MS);
  }
}
