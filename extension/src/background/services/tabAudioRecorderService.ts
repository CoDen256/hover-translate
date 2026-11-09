import { OutboxService } from "../../common/services/outboxService.ts";
import { RecordingHistoryService } from "../../common/services/recordingHistoryService.ts";
import { NotificationService } from "./notificationService.ts";

const OFFSCREEN_URL = "extension/dist/offscreen.html";

interface KeepRecordingResult {
  sha256?: string;
  durationMs?: number;
  error?: string;
}

function getMediaStreamIdAsync(options: chrome.tabCapture.GetMediaStreamOptions): Promise<string> {
  return new Promise((resolve, reject) => {
    chrome.tabCapture.getMediaStreamId(options, (streamId) => {
      if (chrome.runtime.lastError || !streamId) {
        reject(new Error(chrome.runtime.lastError?.message ?? "Failed to get tab capture stream id."));
        return;
      }
      resolve(streamId);
    });
  });
}

// Owns the offscreen-document lifecycle and the tab-audio actions (task 13).
// A service worker cannot reliably hold a MediaRecorder across its own
// suspend/wake cycle, so the actual recording lives in the offscreen
// document (offscreen.ts) — this class only relays commands to it and
// turns a successful "keep" into a capture outbox entry.
//
// Reachable two ways, both ending up here: the keyboard commands
// (manifest "commands") and direct popup messages ("toggleTabRecording"/
// "keepTabAudio"/"getTabRecordingStatus") — the popup is the primary
// surface (feedback is immediate and visible there), the shortcuts are a
// convenience that call the exact same code.
export class TabAudioRecorderService {
  private recordingTabId: number | null = null;

  constructor(
    private readonly outboxService: OutboxService = new OutboxService(),
    private readonly historyService: RecordingHistoryService = new RecordingHistoryService(),
    private readonly notificationService: NotificationService = new NotificationService(),
  ) {
    chrome.commands.onCommand.addListener(this.handleCommand);
    chrome.runtime.onMessage.addListener(this.handleMessage);
  }

  private handleCommand = (command: string): void => {
    if (command === "toggle-tab-recording") {
      this.toggleRecording().catch((error) => console.error("[HoverTranslate] toggle recording failed:", error));
    } else if (command === "keep-tab-audio") {
      this.keepAudio().catch((error) => console.error("[HoverTranslate] keep audio failed:", error));
    }
  };

  private handleMessage = (
    message: { action?: string },
    _sender: chrome.runtime.MessageSender,
    sendResponse: (response?: unknown) => void,
  ): boolean | undefined => {
    if (message?.action === "toggleTabRecording") {
      this.toggleRecording().then(sendResponse);
      return true;
    }
    if (message?.action === "keepTabAudio") {
      this.keepAudio().then(sendResponse);
      return true;
    }
    if (message?.action === "getTabRecordingStatus") {
      this.getStatus().then(sendResponse);
      return true;
    }
    if (message?.action === "getRecordingHistory") {
      this.historyService.getAll().then(sendResponse);
      return true;
    }
    return undefined;
  };

  private async ensureOffscreenDocument(): Promise<void> {
    const hasDocument = await chrome.offscreen.hasDocument();
    if (hasDocument) return;

    await chrome.offscreen.createDocument({
      url: OFFSCREEN_URL,
      reasons: [chrome.offscreen.Reason.USER_MEDIA],
      justification: "Recording tab audio for a stabbur capture",
    });
  }

  private async getActiveTab(): Promise<chrome.tabs.Tab | undefined> {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    return tab;
  }

  public async getStatus(): Promise<{ recording: boolean; tabTitle?: string }> {
    if (this.recordingTabId === null) return { recording: false };
    try {
      const tab = await chrome.tabs.get(this.recordingTabId);
      return { recording: true, tabTitle: tab.title };
    } catch {
      // The recorded tab was closed — the offscreen recorder doesn't know
      // that on its own, so reflect it here instead of claiming to still
      // be recording a tab that no longer exists.
      this.recordingTabId = null;
      return { recording: false };
    }
  }

  public async toggleRecording(): Promise<{ success: boolean; recording: boolean; error?: string }> {
    const tab = await this.getActiveTab();
    if (!tab?.id) {
      return { success: false, recording: false, error: "no active tab" };
    }

    if (this.recordingTabId === tab.id) {
      await chrome.runtime.sendMessage({ target: "offscreen", action: "stopTabRecording" });
      this.recordingTabId = null;
      this.notificationService.show("Recording stopped", tab.title ?? "");
      return { success: true, recording: false };
    }

    try {
      await this.ensureOffscreenDocument();
      const streamId = await getMediaStreamIdAsync({ targetTabId: tab.id });
      const result = await chrome.runtime.sendMessage({ target: "offscreen", action: "startTabRecording", streamId }) as { success: boolean; error?: string };

      if (!result?.success) {
        this.notificationService.show("Recording failed to start", result?.error ?? "unknown error");
        return { success: false, recording: false, error: result?.error ?? "unknown error" };
      }

      this.recordingTabId = tab.id;
      this.notificationService.show("Recording started", tab.title ?? "");
      return { success: true, recording: true };
    } catch (error) {
      const message = error instanceof Error ? error.message : "failed to start recording";
      this.notificationService.show("Recording failed to start", message);
      return { success: false, recording: false, error: message };
    }
  }

  public async keepAudio(): Promise<{ success: boolean; error?: string }> {
    if (this.recordingTabId === null) {
      const message = "not recording — press start first";
      this.notificationService.show("Nothing to keep", message);
      return { success: false, error: message };
    }

    const tab = await this.getActiveTab();
    if (!tab || tab.id !== this.recordingTabId) {
      const message = "switch to the tab you're recording first";
      this.notificationService.show("Wrong tab", message);
      return { success: false, error: message };
    }

    const result = await chrome.runtime.sendMessage({ target: "offscreen", action: "keepTabRecording" }) as KeepRecordingResult;

    if (!result?.sha256 || result.durationMs === undefined) {
      const message = result?.error ?? "keep audio failed";
      await this.historyService.add({
        id: crypto.randomUUID(),
        createdAt: Date.now(),
        durationMs: null,
        tabTitle: tab.title ?? "",
        tabUrl: tab.url ?? "",
        status: "failed",
        errorMessage: message,
      });
      this.notificationService.show("Keep audio failed", message);
      return { success: false, error: message };
    }

    const videoId = this.extractYoutubeVideoId(tab.url);
    const captureId = crypto.randomUUID();

    await this.outboxService.enqueue({
      id: captureId,
      // No text was selected for an audio-only capture — stabbur requires
      // a non-empty selected_text (REQUIRED_CAPTURE_FIELDS), so this is a
      // deliberate placeholder, not a stand-in for real text.
      selected_text: "(audio capture)",
      source: {
        web: tab.url,
        title: tab.title,
        ...(videoId ? { youtube: videoId } : {}),
      },
      audio_blob: result.sha256,
      // The whole uploaded clip is the selection (D11 — the wide clip is
      // never trimmed): marking a narrower interesting span within it
      // would need the operator to mark one, which isn't built here.
      audio_sel_ms: [0, result.durationMs],
    });
    await this.outboxService.flushAll();

    // Precisely check THIS entry, not outbox-wide counts — another
    // unrelated capture could be stuck pending at the same time.
    const stillQueued = await this.outboxService.has(captureId);

    await this.historyService.add({
      id: captureId,
      createdAt: Date.now(),
      durationMs: result.durationMs,
      tabTitle: tab.title ?? "",
      tabUrl: tab.url ?? "",
      status: stillQueued ? "queued" : "sent",
    });

    this.notificationService.show(
      "Audio kept",
      `${Math.round(result.durationMs / 1000)}s from "${tab.title ?? "this tab"}" ${stillQueued ? "— queued, will retry" : "— sent"}`,
    );

    return { success: true };
  }

  private extractYoutubeVideoId(url?: string): string | null {
    if (!url) return null;
    try {
      return new URL(url).searchParams.get("v");
    } catch {
      return null;
    }
  }
}
