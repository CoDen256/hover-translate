import { NotificationService } from "./notificationService.ts";

const OFFSCREEN_URL = "extension/dist/offscreen.html";

interface StopRecordingResult {
  success: boolean;
  id?: string;
  durationMs?: number;
  missingHeadMs?: number;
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
  // Names the take across content script, worker and offscreen document, so a
  // late stop or cancel can only ever act on its own take.
  private segmentTakeId: string | null = null;

  constructor(
    private readonly notificationService: NotificationService = new NotificationService(),
  ) {
    chrome.runtime.onMessage.addListener(this.handleMessage);
    chrome.tabs.onRemoved.addListener((tabId) => {
      if (tabId === this.segmentRecordingTabId && this.segmentTakeId) this.cancelSegmentRecording(this.segmentTakeId);
    });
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
    if (message?.action === "armSegmentRecording") {
      const { mute, takeId } = message as { mute?: boolean; takeId: string };
      this.armSegmentRecording(sender.tab, takeId, mute ?? false).then(sendResponse);
      return true;
    }
    if (message?.action === "stopSegmentRecording") {
      this.stopSegmentRecording(sender.tab, (message as { takeId: string }).takeId)
        .then(sendResponse)
        .catch((error) => sendResponse({ success: false, error: error?.message ?? "recording failed" }));
      return true;
    }
    if (message?.action === "cancelSegmentRecording") {
      this.cancelSegmentRecording((message as { takeId: string }).takeId).then(sendResponse);
      return true;
    }
    // Receiving it is the whole point: a message resets Chrome's 30s idle
    // timer, which would otherwise kill this worker during a long take.
    if (message?.action === "segmentRecordingKeepAlive") {
      sendResponse({ success: true });
      return undefined;
    }
    if (message?.action === "discardSegmentClip") {
      chrome.runtime.sendMessage({
        target: "offscreen", action: "removeAudioOutboxEntry", id: (message as { id?: string }).id,
      }).then(sendResponse).catch(() => sendResponse({ success: false }));
      return true;
    }
    if (message?.action === "trimSegmentRecording") {
      const { id, selStartMs, selEndMs } = message as { id?: string; selStartMs?: number; selEndMs?: number };
      if (!id) {
        sendResponse({ success: false, error: "no recording id" });
        return true;
      }
      chrome.runtime.sendMessage({ target: "offscreen", action: "trimAudioOutboxEntry", id, selStartMs, selEndMs })
        .then(sendResponse)
        .catch((error) => sendResponse({ success: false, error: error?.message }));
      return true;
    }
    // segment-recording fix-loop-round-2 (T-21): relays the recorded clip's
    // bytes back to the content-script panel for a play-the-selection
    // preview, same relay shape as trimSegmentRecording above.
    if (message?.action === "getSegmentRecordingClip") {
      const { id } = message as { id?: string };
      if (!id) {
        sendResponse({ success: false, error: "no recording id" });
        return true;
      }
      chrome.runtime.sendMessage({ target: "offscreen", action: "getAudioOutboxEntryBytes", id })
        .then(sendResponse)
        .catch((error) => sendResponse({ success: false, error: error?.message }));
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
   * Starts the recorder for a bounded take. The content script has already
   * put the player at the span's start; it plays once this resolves.
   * `startedAt` is the recorder's own start instant, from which the caller
   * works out where in the clip the span begins.
   */
  public async armSegmentRecording(
    tab: chrome.tabs.Tab | undefined,
    takeId: string,
    mute: boolean,
  ): Promise<{ success: boolean; startedAt?: number; error?: string }> {
    if (this.recordingTabId !== null) {
      return { success: false, error: "the recording pill is already capturing a tab" };
    }
    if (this.segmentRecordingTabId !== null) {
      return { success: false, error: "a segment recording is already running" };
    }
    if (!tab?.id) {
      return { success: false, error: "no active tab" };
    }

    this.segmentRecordingTabId = tab.id;
    this.segmentTakeId = takeId;

    try {
      await this.ensureOffscreenDocument();
      const streamId = await getMediaStreamIdAsync({ targetTabId: tab.id });
      const startResult = await chrome.runtime.sendMessage({
        target: "offscreen",
        action: "startTabRecording",
        streamId,
        mute,
        takeId,
      }) as { success: boolean; startedAt?: number; error?: string };

      if (!startResult?.success) {
        this.releaseSegmentTake(takeId);
        return { success: false, error: startResult?.error ?? "tab capture refused" };
      }
      if (this.segmentTakeId !== takeId) {
        // Cancelled while the recorder was still starting.
        await this.discardOffscreen(takeId);
        return { success: false, error: "cancelled" };
      }
      return { success: true, startedAt: startResult.startedAt };
    } catch (error) {
      this.releaseSegmentTake(takeId);
      return { success: false, error: error instanceof Error ? error.message : "segment recording failed to start" };
    }
  }

  private releaseSegmentTake(takeId: string): void {
    if (this.segmentTakeId !== takeId) return;
    this.segmentTakeId = null;
    this.segmentRecordingTabId = null;
  }

  private async discardOffscreen(takeId: string): Promise<void> {
    await chrome.runtime.sendMessage({ target: "offscreen", action: "discardTabRecording", takeId })
      .catch(() => undefined);
  }

  /** Stops a take and returns the finished clip. Always forwarded: this
   *  worker may have restarted and forgotten a take the offscreen document
   *  is still recording. */
  public async stopSegmentRecording(
    tab: chrome.tabs.Tab | undefined,
    takeId: string,
  ): Promise<{ success: boolean; id?: string; durationMs?: number; missingHeadMs?: number; error?: string }> {
    const stopResult = await chrome.runtime.sendMessage({
      target: "offscreen",
      action: "stopTabRecording",
      takeId,
      tabTitle: tab?.title ?? "",
      tabUrl: tab?.url ?? "",
    }).finally(() => this.releaseSegmentTake(takeId)) as StopRecordingResult;

    if (!stopResult?.success || stopResult.durationMs === undefined) {
      return { success: false, error: stopResult?.error ?? "recording failed" };
    }
    return {
      success: true,
      id: stopResult.id,
      durationMs: stopResult.durationMs,
      missingHeadMs: stopResult.missingHeadMs,
    };
  }

  /** Discards a take without saving anything. */
  public async cancelSegmentRecording(takeId: string): Promise<{ success: boolean }> {
    await this.discardOffscreen(takeId);
    this.releaseSegmentTake(takeId);
    return { success: true };
  }
}
