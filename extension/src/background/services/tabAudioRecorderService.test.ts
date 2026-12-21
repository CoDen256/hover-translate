import { describe, expect, it, vi } from "vitest";

/**
 * segment-recording fix-loop-round-1 (bug 3): arming and stopping a segment
 * take are now two separate messages (`armSegmentRecording` /
 * `stopSegmentRecording`) instead of one `startSegmentRecording` that waited
 * out the whole span internally — the content script now owns the
 * cancellable wait and only seeks/plays once arming is confirmed, so no
 * offscreen-document setup latency ever lands inside the recorded window.
 * These tests cover the background half of that split: arming starts the
 * offscreen recorder and claims the tab; cancelling discards rather than
 * stopping (never the pill's "stop and save" semantics); the pill and a
 * segment take still refuse each other.
 */
function installChromeStub(sendMessage: ReturnType<typeof vi.fn>) {
  (globalThis as unknown as { chrome: unknown }).chrome = {
    runtime: {
      onMessage: { addListener: () => undefined },
      sendMessage,
      lastError: undefined,
    },
    offscreen: {
      hasDocument: () => Promise.resolve(true),
      createDocument: () => Promise.resolve(),
      Reason: { USER_MEDIA: "USER_MEDIA" },
    },
    tabCapture: {
      getMediaStreamId: (_options: unknown, cb: (id: string) => void) => cb("stream-1"),
    },
    tabs: {
      query: () => Promise.resolve([{ id: 1, title: "Test tab", url: "https://example.com" }]),
      get: () => Promise.resolve({ id: 1, title: "Test tab" }),
    },
  };
}

describe("TabAudioRecorderService segment recording", () => {
  it("arms the offscreen recorder and claims the tab", async () => {
    const sendMessage = vi.fn((message: { action?: string }) => {
      if (message.action === "startTabRecording") return Promise.resolve({ success: true });
      return Promise.resolve({});
    });
    installChromeStub(sendMessage);

    const { TabAudioRecorderService } = await import("./tabAudioRecorderService.ts");
    const service = new TabAudioRecorderService();
    const tab = { id: 1, title: "Test tab", url: "https://example.com" } as chrome.tabs.Tab;

    const result = await service.armSegmentRecording(tab, false);
    expect(result.success).toBe(true);
    expect(sendMessage).toHaveBeenCalledWith(expect.objectContaining({ action: "startTabRecording" }));

    // Arming again while already armed must refuse — only one offscreen
    // MediaRecorder exists.
    const second = await service.armSegmentRecording(tab, false);
    expect(second.success).toBe(false);
  });

  it("stops an armed take and returns the finished clip", async () => {
    const sendMessage = vi.fn((message: { action?: string }) => {
      if (message.action === "startTabRecording") return Promise.resolve({ success: true });
      if (message.action === "stopTabRecording") return Promise.resolve({ success: true, id: "x", durationMs: 4300 });
      return Promise.resolve({});
    });
    installChromeStub(sendMessage);

    const { TabAudioRecorderService } = await import("./tabAudioRecorderService.ts");
    const service = new TabAudioRecorderService();
    const tab = { id: 1, title: "Test tab", url: "https://example.com" } as chrome.tabs.Tab;

    await service.armSegmentRecording(tab, false);
    const result = await service.stopSegmentRecording(tab);
    expect(result).toEqual({ success: true, id: "x", durationMs: 4300 });
  });

  it("cancel discards rather than stopping the take, and is a no-op with nothing armed", async () => {
    const sendMessage = vi.fn((message: { action?: string }) => {
      if (message.action === "startTabRecording") return Promise.resolve({ success: true });
      if (message.action === "discardTabRecording") return Promise.resolve({ success: true });
      if (message.action === "stopTabRecording") return Promise.resolve({ success: true, id: "x", durationMs: 1 });
      return Promise.resolve({});
    });
    installChromeStub(sendMessage);

    const { TabAudioRecorderService } = await import("./tabAudioRecorderService.ts");
    const service = new TabAudioRecorderService();
    const tab = { id: 1, title: "Test tab", url: "https://example.com" } as chrome.tabs.Tab;

    await service.armSegmentRecording(tab, false);
    const cancelResult = await service.cancelSegmentRecording();
    expect(cancelResult.success).toBe(true);
    expect(sendMessage).toHaveBeenCalledWith(expect.objectContaining({ action: "discardTabRecording" }));
    expect(sendMessage).not.toHaveBeenCalledWith(expect.objectContaining({ action: "stopTabRecording" }));

    // Nothing armed anymore — a second cancel must not touch offscreen at all.
    sendMessage.mockClear();
    const secondCancel = await service.cancelSegmentRecording();
    expect(secondCancel.success).toBe(true);
    expect(sendMessage).not.toHaveBeenCalled();
  });

  it("refuses a segment take while the free-running pill is recording this tab", async () => {
    const sendMessage = vi.fn(() => Promise.resolve({ success: true }));
    installChromeStub(sendMessage);

    const { TabAudioRecorderService } = await import("./tabAudioRecorderService.ts");
    const service = new TabAudioRecorderService();
    // Reach in to simulate the pill already owning the tab — the two
    // recorders share one offscreen MediaRecorder and must refuse each
    // other rather than race for it.
    (service as unknown as { recordingTabId: number | null }).recordingTabId = 1;

    const tab = { id: 1, title: "Test tab", url: "https://example.com" } as chrome.tabs.Tab;
    const result = await service.armSegmentRecording(tab, false);
    expect(result.success).toBe(false);
    expect(result.error).toMatch(/pill/i);
  });

  // T-21 fix (bug A): the content-script panel's play-the-selection control
  // fetches the recorded clip's bytes through this background relay (it
  // cannot reach IndexedDB in the offscreen document's origin itself).
  it("relays getSegmentRecordingClip to the offscreen document", async () => {
    const sendMessage = vi.fn((message: { action?: string; target?: string }) => {
      if (message.target === "offscreen" && message.action === "getAudioOutboxEntryBytes") {
        return Promise.resolve({ success: true, bytes: new ArrayBuffer(4), mimeType: "audio/webm", durationMs: 500 });
      }
      return Promise.resolve({});
    });
    installChromeStub(sendMessage);

    const { TabAudioRecorderService } = await import("./tabAudioRecorderService.ts");
    const service = new TabAudioRecorderService();
    const handleMessage = (service as unknown as {
      handleMessage: (
        message: { action?: string; id?: string },
        sender: chrome.runtime.MessageSender,
        sendResponse: (response?: unknown) => void,
      ) => boolean | undefined;
    }).handleMessage;

    const sendResponse = vi.fn();
    const handled = handleMessage({ action: "getSegmentRecordingClip", id: "clip-1" }, {}, sendResponse);
    expect(handled).toBe(true);
    await Promise.resolve();
    await Promise.resolve();
    expect(sendMessage).toHaveBeenCalledWith(
      expect.objectContaining({ target: "offscreen", action: "getAudioOutboxEntryBytes", id: "clip-1" }),
    );
    expect(sendResponse).toHaveBeenCalledWith(expect.objectContaining({ success: true, durationMs: 500 }));
  });

  it("refuses getSegmentRecordingClip with no id, without touching offscreen", async () => {
    const sendMessage = vi.fn(() => Promise.resolve({}));
    installChromeStub(sendMessage);

    const { TabAudioRecorderService } = await import("./tabAudioRecorderService.ts");
    const service = new TabAudioRecorderService();
    const handleMessage = (service as unknown as {
      handleMessage: (
        message: { action?: string },
        sender: chrome.runtime.MessageSender,
        sendResponse: (response?: unknown) => void,
      ) => boolean | undefined;
    }).handleMessage;

    const sendResponse = vi.fn();
    handleMessage({ action: "getSegmentRecordingClip" }, {}, sendResponse);
    expect(sendResponse).toHaveBeenCalledWith(expect.objectContaining({ success: false }));
    expect(sendMessage).not.toHaveBeenCalled();
  });
});
