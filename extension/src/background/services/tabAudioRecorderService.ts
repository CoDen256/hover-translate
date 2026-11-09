import { AudioOutboxService } from "../../common/services/audioOutboxService.ts";
import { NotificationService } from "./notificationService.ts";

const OFFSCREEN_URL = "extension/dist/offscreen.html";

interface StopRecordingResult {
  success: boolean;
  buffer?: ArrayBuffer;
  mimeType?: string;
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

// Owns the offscreen-document lifecycle and the record start/stop action
// (task 13, redesigned). A service worker cannot reliably hold a
// MediaRecorder across its own suspend/wake cycle, so the actual
// recording lives in the offscreen document (offscreen.ts) — that
// document only turns tab audio into bytes and hands them back; this
// class is the one that touches chrome.storage/IndexedDB (via
// AudioOutboxService), since that's a context known to support it.
//
// Reachable two ways, both ending up here: the Alt+Shift+R keyboard
// command and the popup's Start/Stop button — the popup is the primary
// surface, the shortcut is a convenience calling the same code.
export class TabAudioRecorderService {
  private recordingTabId: number | null = null;

  constructor(
    private readonly audioOutboxService: AudioOutboxService = new AudioOutboxService(),
    private readonly notificationService: NotificationService = new NotificationService(),
  ) {
    chrome.commands.onCommand.addListener(this.handleCommand);
    chrome.runtime.onMessage.addListener(this.handleMessage);
  }

  private handleCommand = (command: string): void => {
    if (command === "toggle-tab-recording") {
      this.toggleRecording().catch((error) => console.error("[HoverTranslate] toggle recording failed:", error));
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
    if (message?.action === "getTabRecordingStatus") {
      this.getStatus().then(sendResponse);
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
    if (this.recordingTabId !== null) {
      return this.stopRecording();
    }
    return this.startRecording();
  }

  private async startRecording(): Promise<{ success: boolean; recording: boolean; error?: string }> {
    const tab = await this.getActiveTab();
    if (!tab?.id) {
      return { success: false, recording: false, error: "no active tab" };
    }

    try {
      await this.ensureOffscreenDocument();
      const streamId = await getMediaStreamIdAsync({ targetTabId: tab.id });
      const result = await chrome.runtime.sendMessage({ target: "offscreen", action: "startTabRecording", streamId }) as { success: boolean; error?: string };

      if (!result?.success) {
        this.notificationService.show("Recording failed to start", result?.error ?? "unknown error", true);
        return { success: false, recording: false, error: result?.error ?? "unknown error" };
      }

      this.recordingTabId = tab.id;
      this.notificationService.show("Recording started", tab.title ?? "");
      return { success: true, recording: true };
    } catch (error) {
      const message = error instanceof Error ? error.message : "failed to start recording";
      this.notificationService.show("Recording failed to start", message, true);
      return { success: false, recording: false, error: message };
    }
  }

  private async stopRecording(): Promise<{ success: boolean; recording: boolean; error?: string }> {
    const tab = await this.getActiveTab();
    const recordedTabId = this.recordingTabId;
    this.recordingTabId = null;

    const result = await chrome.runtime.sendMessage({ target: "offscreen", action: "stopTabRecording" }) as StopRecordingResult;

    if (!result?.success || !result.buffer || result.durationMs === undefined) {
      const message = result?.error ?? "recording failed";
      this.notificationService.show("Recording failed", message, true);
      return { success: false, recording: false, error: message };
    }

    let tabTitle = tab?.title ?? "";
    let tabUrl = tab?.url ?? "";
    if (tab?.id !== recordedTabId) {
      // Active tab changed between recordedTabId and now — best effort,
      // the recording itself is unaffected either way.
      try {
        const recordedTab = await chrome.tabs.get(recordedTabId!);
        tabTitle = recordedTab.title ?? "";
        tabUrl = recordedTab.url ?? "";
      } catch { /* tab closed — keep whatever we have */ }
    }

    const audioBlob = new Blob([result.buffer], { type: result.mimeType ?? "audio/webm" });
    await this.audioOutboxService.add({
      id: crypto.randomUUID(),
      audio: audioBlob,
      createdAt: Date.now(),
      durationMs: result.durationMs,
      tabTitle,
      tabUrl,
    });

    this.notificationService.show(
      "Recording saved",
      `${Math.round(result.durationMs / 1000)}s from "${tabTitle || "this tab"}" — review it in the Audio tab`,
    );

    return { success: true, recording: false };
  }
}
