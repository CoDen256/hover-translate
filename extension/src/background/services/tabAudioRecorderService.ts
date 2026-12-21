import { NotificationService } from "./notificationService.ts";

const OFFSCREEN_URL = "extension/dist/offscreen.html";

interface StopRecordingResult {
  success: boolean;
  id?: string;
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
// (task 13, redesigned; D6 of capture-and-tooltip-ux repurposes the
// shortcut and adds the pill as a second caller). A service worker cannot
// reliably hold a MediaRecorder across its own suspend/wake cycle, so the
// actual recording — and its persistence into IndexedDB once finished —
// lives entirely in the offscreen document (offscreen.ts). This class only
// drives tabCapture plumbing and relays start/stop; it never touches the
// recorded bytes themselves, which never cross chrome.runtime.sendMessage.
//
// Three callers, one source of truth here: the popup's Start/Stop button
// (unchanged, `toggleTabRecording` — task 5.12/A16), the content-script
// pill (`requestPillStart`/`requestPillStop`), and the `toggle-tab-
// recording` command, which now only toggles the pill's visibility
// (quickNoteCommandService's sibling — see captureCommandService for the
// pattern) rather than calling into this class at all.
export class TabAudioRecorderService {
  private recordingTabId: number | null = null;
  private recordingStartedAt: number | null = null;
  // segment-recording 2.1–2.4: a second, bounded take, tracked separately
  // from the free-running pill above so the two can refuse each other
  // (only one offscreen MediaRecorder exists) without the pill's own
  // state ever being touched.
  private segmentRecordingTabId: number | null = null;
  private segmentCancelRequested = false;
  private segmentCancelResolver: (() => void) | null = null;

  constructor(
    private readonly notificationService: NotificationService = new NotificationService(),
  ) {
    chrome.runtime.onMessage.addListener(this.handleMessage);
  }

  private handleMessage = (
    message: { action?: string },
    sender: chrome.runtime.MessageSender,
    sendResponse: (response?: unknown) => void,
  ): boolean | undefined => {
    if (message?.action === "toggleTabRecording") {
      this.toggleRecording().then(sendResponse);
      return true;
    }
    if (message?.action === "getTabRecordingStatus") {
      this.getStatus(sender.tab?.id).then(sendResponse);
      return true;
    }
    if (message?.action === "requestPillStart") {
      this.startRecording(sender.tab).then(sendResponse);
      return true;
    }
    if (message?.action === "requestPillStop") {
      this.stopRecording().then(sendResponse);
      return true;
    }
    if (message?.action === "startSegmentRecording") {
      this.startSegmentRecording(sender.tab, (message as { durationMs?: number }).durationMs ?? 0, (message as { mute?: boolean }).mute ?? false)
        .then(sendResponse);
      return true;
    }
    if (message?.action === "cancelSegmentRecording") {
      this.cancelSegmentRecording().then(sendResponse);
      return true;
    }
    if (message?.action === "trimSegmentRecording") {
      const { id, selStartMs, selEndMs } = message as { id?: string; selStartMs?: number; selEndMs?: number };
      if (!id) {
        sendResponse({ success: false, error: "no recording id" });
        return true;
      }
      chrome.runtime.sendMessage({ target: "offscreen", action: "trimAudioOutboxEntry", id, selStartMs, selEndMs })
        .then(sendResponse);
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

  public async getStatus(
    callerTabId?: number,
  ): Promise<{ recording: boolean; tabTitle?: string; elapsedMs?: number; isCallerTab?: boolean }> {
    if (this.recordingTabId === null) return { recording: false };
    try {
      const tab = await chrome.tabs.get(this.recordingTabId);
      return {
        recording: true,
        tabTitle: tab.title,
        elapsedMs: this.recordingStartedAt ? Date.now() - this.recordingStartedAt : 0,
        isCallerTab: callerTabId !== undefined && callerTabId === this.recordingTabId,
      };
    } catch {
      // The recorded tab was closed — the offscreen recorder doesn't know
      // that on its own, so reflect it here instead of claiming to still
      // be recording a tab that no longer exists.
      this.recordingTabId = null;
      this.recordingStartedAt = null;
      return { recording: false };
    }
  }

  public async toggleRecording(): Promise<{ success: boolean; recording: boolean; error?: string }> {
    if (this.recordingTabId !== null) {
      return this.stopRecording();
    }
    return this.startRecording();
  }

  private async startRecording(
    tabOverride?: chrome.tabs.Tab,
  ): Promise<{ success: boolean; recording: boolean; error?: string; blockedByTabTitle?: string }> {
    const tab = tabOverride ?? await this.getActiveTab();
    if (!tab?.id) {
      return { success: false, recording: false, error: "no active tab" };
    }

    // A12: refuse rather than interrupt — only one tab can be captured.
    // Claimed here, synchronously (no `await` between this check and the
    // assignment below), to close the race between two near-simultaneous
    // requestPillStart calls — the slow part (ensureOffscreenDocument,
    // getMediaStreamIdAsync, the offscreen round-trip) all happens AFTER
    // the claim, so a second caller arriving during that window sees
    // recordingTabId already set and is refused rather than silently
    // discarding the first recording in offscreen's stopAndDiscard().
    if (this.recordingTabId !== null) {
      let blockedByTabTitle = "another tab";
      try {
        blockedByTabTitle = (await chrome.tabs.get(this.recordingTabId)).title ?? blockedByTabTitle;
      } catch { /* recorded tab gone — getStatus() will notice and clear it next poll */ }
      return { success: false, recording: true, error: "a recording is already running", blockedByTabTitle };
    }
    // segment-recording: only one offscreen MediaRecorder exists — refuse
    // the pill rather than stealing the stream out from under a take.
    if (this.segmentRecordingTabId !== null) {
      return { success: false, recording: false, error: "a segment recording is in progress on this tab" };
    }
    this.recordingTabId = tab.id;
    this.recordingStartedAt = Date.now();

    try {
      await this.ensureOffscreenDocument();
      const streamId = await getMediaStreamIdAsync({ targetTabId: tab.id });
      const result = await chrome.runtime.sendMessage({ target: "offscreen", action: "startTabRecording", streamId }) as { success: boolean; error?: string };

      if (!result?.success) {
        this.recordingTabId = null;
        this.recordingStartedAt = null;
        this.notificationService.show("Recording failed to start", result?.error ?? "unknown error", true);
        return { success: false, recording: false, error: result?.error ?? "unknown error" };
      }

      this.notificationService.show("Recording started", tab.title ?? "");
      return { success: true, recording: true };
    } catch (error) {
      this.recordingTabId = null;
      this.recordingStartedAt = null;
      const message = error instanceof Error ? error.message : "failed to start recording";
      this.notificationService.show("Recording failed to start", message, true);
      return { success: false, recording: false, error: message };
    }
  }

  private async stopRecording(): Promise<{ success: boolean; recording: boolean; error?: string }> {
    if (this.recordingTabId === null) {
      return { success: true, recording: false };
    }

    const recordedTabId = this.recordingTabId;
    this.recordingTabId = null;
    this.recordingStartedAt = null;

    let tabTitle = "";
    let tabUrl = "";
    try {
      const recordedTab = await chrome.tabs.get(recordedTabId!);
      tabTitle = recordedTab.title ?? "";
      tabUrl = recordedTab.url ?? "";
    } catch { /* tab closed — offscreen still has the audio, just no provenance */ }

    const result = await chrome.runtime.sendMessage({ target: "offscreen", action: "stopTabRecording", tabTitle, tabUrl }) as StopRecordingResult;

    if (!result?.success || result.durationMs === undefined) {
      const message = result?.error ?? "recording failed";
      this.notificationService.show("Recording failed", message, true);
      return { success: false, recording: false, error: message };
    }

    this.notificationService.show(
      "Recording saved",
      `${Math.round(result.durationMs / 1000)}s from "${tabTitle || "this tab"}" — review it in the Audio tab`,
    );

    return { success: true, recording: false };
  }

  /**
   * segment-recording 2.1–2.4: starts a tab-audio take, waits exactly
   * `durationMs`, then stops it on its own — reusing the SAME offscreen
   * start/stop messages as the free-running pill above, which is the only
   * part of the recorder that actually owns a MediaRecorder. This method
   * is the only new thing: the orchestration that bounds it.
   */
  public async startSegmentRecording(
    tab: chrome.tabs.Tab | undefined,
    durationMs: number,
    mute: boolean,
  ): Promise<{ success: boolean; id?: string; durationMs?: number; error?: string; cancelled?: boolean }> {
    if (this.recordingTabId !== null) {
      return { success: false, error: "the recording pill is already capturing this tab" };
    }
    if (this.segmentRecordingTabId !== null) {
      return { success: false, error: "a segment recording is already running" };
    }
    if (!tab?.id) {
      return { success: false, error: "no active tab" };
    }

    this.segmentRecordingTabId = tab.id;
    this.segmentCancelRequested = false;

    try {
      await this.ensureOffscreenDocument();
      const streamId = await getMediaStreamIdAsync({ targetTabId: tab.id });
      const startResult = await chrome.runtime.sendMessage({
        target: "offscreen",
        action: "startTabRecording",
        streamId,
        mute,
      }) as { success: boolean; error?: string };

      if (!startResult?.success) {
        this.segmentRecordingTabId = null;
        return { success: false, error: startResult?.error ?? "tab capture refused" };
      }

      // Cancellable wait: a cancel mid-take resolves this immediately
      // rather than after the full duration (task 2.4).
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, durationMs);
        this.segmentCancelResolver = () => {
          clearTimeout(timer);
          resolve();
        };
      });
      this.segmentCancelResolver = null;

      if (this.segmentCancelRequested) {
        await chrome.runtime.sendMessage({ target: "offscreen", action: "discardTabRecording" });
        this.segmentRecordingTabId = null;
        return { success: false, cancelled: true };
      }

      const stopResult = await chrome.runtime.sendMessage({
        target: "offscreen",
        action: "stopTabRecording",
        tabTitle: tab.title ?? "",
        tabUrl: tab.url ?? "",
      }) as StopRecordingResult;
      this.segmentRecordingTabId = null;

      if (!stopResult?.success || stopResult.durationMs === undefined) {
        return { success: false, error: stopResult?.error ?? "recording failed" };
      }
      return { success: true, id: stopResult.id, durationMs: stopResult.durationMs };
    } catch (error) {
      this.segmentRecordingTabId = null;
      return { success: false, error: error instanceof Error ? error.message : "segment recording failed" };
    }
  }

  public async cancelSegmentRecording(): Promise<{ success: boolean }> {
    this.segmentCancelRequested = true;
    this.segmentCancelResolver?.();
    return { success: true };
  }
}
