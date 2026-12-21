import { describe, expect, it, vi } from "vitest";
import type { VideoController } from "../core/videoController.ts";

/**
 * segment-recording fix-loop-round-1 (bug 3): recording used to seek/play
 * BEFORE arming the recorder, so the offscreen-document setup round-trip
 * (which can take tens to hundreds of ms) ran while the video was already
 * playing past the intended start — the first slice of every take was lost.
 * This proves the fix at the one place that matters: the order of calls.
 * Arming must complete, successfully, before the player is ever touched.
 */
function installChromeStub(calls: string[], responses: Record<string, unknown>) {
  (globalThis as unknown as { chrome: unknown }).chrome = {
    runtime: {
      sendMessage: vi.fn((message: { action: string }) => {
        calls.push(message.action);
        return Promise.resolve(responses[message.action] ?? { success: true });
      }),
    },
  };
}

function makeFakeVideoController(calls: string[]): VideoController {
  return {
    seekTo: (seconds: number) => { calls.push(`seekTo:${seconds}`); },
    play: () => { calls.push("play"); return Promise.resolve(); },
    capturePlaybackState: () => ({ currentTimeSeconds: 0, paused: true }),
    restorePlaybackState: () => { calls.push("restore"); return Promise.resolve(); },
  } as unknown as VideoController;
}

describe("SegmentRecordingService.run ordering", () => {
  it("arms the recorder before seeking/playing — no setup latency inside the recorded window", async () => {
    const calls: string[] = [];
    installChromeStub(calls, {
      armSegmentRecording: { success: true },
      stopSegmentRecording: { success: true, id: "take-1", durationMs: 50 },
    });

    const { SegmentRecordingService } = await import("./segmentRecordingService.ts");
    const videoController = makeFakeVideoController(calls);
    const service = new SegmentRecordingService(videoController);

    const handle = service.run({
      spanStartMs: 1000,
      spanEndMs: 1050,
      mute: false,
      restorePosition: true,
    });

    const outcome = await handle.outcome;

    expect(outcome).toEqual({ success: true, audioOutboxId: "take-1", recordedDurationMs: 50 });
    const armIdx = calls.indexOf("armSegmentRecording");
    const seekIdx = calls.indexOf("seekTo:1");
    const playIdx = calls.indexOf("play");
    expect(armIdx).toBeGreaterThanOrEqual(0);
    expect(seekIdx).toBeGreaterThan(armIdx);
    expect(playIdx).toBeGreaterThan(seekIdx);
    // The restore (S4) still runs on the success path.
    expect(calls).toContain("restore");
  });

  it("never seeks/plays when arming fails", async () => {
    const calls: string[] = [];
    installChromeStub(calls, {
      armSegmentRecording: { success: false, error: "tab capture refused" },
    });

    const { SegmentRecordingService } = await import("./segmentRecordingService.ts");
    const videoController = makeFakeVideoController(calls);
    const service = new SegmentRecordingService(videoController);

    const handle = service.run({
      spanStartMs: 1000,
      spanEndMs: 1050,
      mute: false,
      restorePosition: true,
    });

    const outcome = await handle.outcome;
    expect(outcome.success).toBe(false);
    expect(calls).not.toContain("seekTo:1");
    expect(calls).not.toContain("play");
    // Still restored, even though the take never started (S4: every exit path).
    expect(calls).toContain("restore");
  });

  it("cancelling before arming resolves is honoured as soon as arming responds", async () => {
    const calls: string[] = [];
    installChromeStub(calls, {
      armSegmentRecording: { success: true },
      cancelSegmentRecording: { success: true },
    });

    const { SegmentRecordingService } = await import("./segmentRecordingService.ts");
    const videoController = makeFakeVideoController(calls);
    const service = new SegmentRecordingService(videoController);

    const handle = service.run({
      spanStartMs: 1000,
      spanEndMs: 1050,
      mute: false,
      restorePosition: true,
    });
    handle.cancel();

    const outcome = await handle.outcome;
    expect(outcome).toEqual({ success: false, cancelled: true });
    expect(calls).not.toContain("seekTo:1");
    expect(calls).not.toContain("play");
    expect(calls).toContain("cancelSegmentRecording");
  });
});
