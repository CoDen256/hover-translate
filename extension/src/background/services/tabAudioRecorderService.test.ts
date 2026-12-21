import { describe, expect, it, vi } from "vitest";

/**
 * segment-recording task 2.2/2.4: "restore must run on every exit path
 * including throw and cancel; prove it with a forced failure, not by
 * inspection." This proves the CANCEL path specifically: a cancel must
 * resolve startSegmentRecording immediately (not after the full requested
 * duration) and must discard the take — never the pill's "stop and save"
 * (offscreen's stopTabRecording), which would keep a half-recorded clip.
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

describe("TabAudioRecorderService.startSegmentRecording cancellation", () => {
  it("resolves immediately on cancel, discarding rather than stopping the take", async () => {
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
    const startedAt = Date.now();
    const runPromise = service.startSegmentRecording(tab, 60_000, false);

    // Cancel almost immediately — well before the 60s requested duration.
    // A short real delay (rather than a microtask tick) gives the several
    // awaited setup steps (ensureOffscreenDocument, getMediaStreamIdAsync,
    // the startTabRecording round trip) room to actually reach the
    // cancellable wait before cancel() is called.
    await new Promise((resolve) => setTimeout(resolve, 50));
    const cancelResult = await service.cancelSegmentRecording();
    expect(cancelResult.success).toBe(true);

    const result = await runPromise;
    const elapsed = Date.now() - startedAt;

    expect(result).toEqual({ success: false, cancelled: true });
    expect(elapsed).toBeLessThan(5000);
    expect(sendMessage).toHaveBeenCalledWith(expect.objectContaining({ action: "discardTabRecording" }));
    expect(sendMessage).not.toHaveBeenCalledWith(expect.objectContaining({ action: "stopTabRecording" }));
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
    const result = await service.startSegmentRecording(tab, 1000, false);
    expect(result.success).toBe(false);
    expect(result.error).toMatch(/pill/i);
  });
});
