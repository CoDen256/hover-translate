import { OutboxService } from "../../common/services/outboxService.ts";
import { CreateCaptureParams } from "../../common/types/stabbur.ts";
import { NotificationService } from "./notificationService.ts";

// Owns the capture outbox's single network-facing flush loop. Content
// scripts only ever enqueue (via message) — flushing happens here, in the
// background, so a capture's delivery doesn't depend on the originating
// tab/content-script instance staying alive.
export class CaptureOutboxBackgroundService {
  constructor(
    private readonly outboxService: OutboxService = new OutboxService(),
    private readonly notificationService: NotificationService = new NotificationService(),
  ) {
    chrome.runtime.onMessage.addListener(this.handleMessage);
    chrome.runtime.onStartup.addListener(() => this.outboxService.flushAll());
    this.outboxService.flushAll();
  }

  private handleMessage = (
    message: { action?: string; data?: CreateCaptureParams },
    _sender: chrome.runtime.MessageSender,
    sendResponse: (response?: unknown) => void,
  ): boolean | undefined => {
    if (message?.action === "enqueueCapture" && message.data) {
      const captureId = message.data.id;
      this.outboxService.enqueue(message.data)
        .then(() => this.outboxService.flushAll())
        .then(() => this.outboxService.has(captureId))
        .then((stillQueued) => {
          const preview = message.data?.selected_text?.slice(0, 60) ?? "";
          this.notificationService.show(
            "Captured",
            stillQueued ? `"${preview}" — queued, will retry` : `"${preview}" — sent`,
          );
          sendResponse({ success: true, queued: stillQueued });
        })
        .catch((error) => {
          this.notificationService.show("Capture failed", error?.message ?? "unknown error", true);
          sendResponse({ success: false, error: error?.message });
        });
      return true;
    }

    if (message?.action === "getOutboxStatus") {
      this.outboxService.getCounts().then((counts) => sendResponse(counts));
      return true;
    }

    if (message?.action === "flushOutbox") {
      this.outboxService.flushAll().then(() => sendResponse({ success: true }));
      return true;
    }

    return undefined;
  };
}
