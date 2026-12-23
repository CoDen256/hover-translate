import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SegmentRecordingService } from "./segmentRecordingService.ts";
import type { VideoController } from "../core/videoController.ts";

/** A player whose clock runs with the fake timers, starting `latencyMs`
 *  after play() resolves, and which can be stalled. */
function makePlayer(latencyMs = 0) {
  const player = { calls: [] as string[], positionMs: 0, playingSince: null as number | null, src: "a", rate: 1, stalledMs: 0 };
  const timeMs = () => (player.playingSince === null
    ? player.positionMs
    : player.positionMs + Math.max(0, Date.now() - player.playingSince - player.stalledMs));
  const controller = {
    capturePlaybackState: () => ({ currentTimeSeconds: 99, paused: true, playbackRate: 1, src: "a" }),
    beginTake: async (seconds: number) => { player.calls.push("begin"); player.positionMs = seconds * 1000; },
    endTake: () => { player.calls.push("end"); },
    pause: () => { player.calls.push("pause"); },
    play: async () => { player.calls.push("play"); player.playingSince = Date.now() + latencyMs; },
    get playback() {
      return { timeMs: timeMs(), paused: player.playingSince === null, ended: false, rate: player.rate, src: player.src };
    },
    restorePlaybackState: async () => { player.calls.push("restore"); return player.src === "a"; },
    restorePlaybackRate: () => { player.calls.push("rate"); },
  } as unknown as VideoController;
  return { player, controller };
}

let sent: string[];
let armDelayMs: number;
let stopDelayMs: number;

beforeEach(() => {
  vi.useFakeTimers();
  sent = [];
  armDelayMs = 0;
  stopDelayMs = 0;
  let recorderStartedAt = 0;
  vi.stubGlobal("window", { addEventListener: () => undefined, removeEventListener: () => undefined });
  vi.stubGlobal("chrome", {
    runtime: {
      sendMessage: async ({ action }: { action: string }) => {
        sent.push(action);
        if (action === "armSegmentRecording") {
          recorderStartedAt = Date.now();
          await new Promise((resolve) => setTimeout(resolve, armDelayMs));
          return { success: true, startedAt: recorderStartedAt };
        }
        if (action === "stopSegmentRecording") {
          const durationMs = Date.now() - recorderStartedAt;
          await new Promise((resolve) => setTimeout(resolve, stopDelayMs));
          return { success: true, id: "clip", durationMs, missingHeadMs: 0 };
        }
        return { success: true };
      },
    },
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const span = { spanStartMs: 5000, spanEndMs: 8000, mute: false, restorePosition: true };

describe("SegmentRecordingService", () => {
  it("reports where in the clip the span starts, whatever starting up cost", async () => {
    armDelayMs = 180;
    const { controller } = makePlayer(320);
    const { outcome } = new SegmentRecordingService(controller).run(span);
    await vi.advanceTimersByTimeAsync(5000);
    const result = await outcome;
    expect(result).toMatchObject({ success: true, audioOutboxId: "clip", restored: true });
    expect(result.leadMs).toBeCloseTo(500, -1);
    expect(result.recordedDurationMs).toBe(3000);
  });

  it("fails, and restores, when the player stalls mid-take", async () => {
    const { player, controller } = makePlayer();
    const { outcome } = new SegmentRecordingService(controller).run(span);
    await vi.advanceTimersByTimeAsync(1000);
    player.stalledMs = 600;
    await vi.advanceTimersByTimeAsync(5000);
    expect(await outcome).toMatchObject({ success: false, restored: true, error: expect.stringMatching(/stalled/) });
    expect(sent).toContain("cancelSegmentRecording");
  });

  it.each([
    ["skipped", (p: { stalledMs: number }) => { p.stalledMs = -5000; }],
    ["speed", (p: { rate: number }) => { p.rate = 1.5; }],
  ])("does not pass off a take as good when the video is %s midway", async (reason, disturb) => {
    const { player, controller } = makePlayer();
    const { outcome } = new SegmentRecordingService(controller).run(span);
    await vi.advanceTimersByTimeAsync(1000);
    disturb(player);
    await vi.advanceTimersByTimeAsync(5000);
    expect(await outcome).toMatchObject({ success: false, restored: true, error: expect.stringContaining(reason) });
  });

  it("still restores the player when the extension was reloaded mid-take", async () => {
    const { player, controller } = makePlayer();
    const { outcome } = new SegmentRecordingService(controller).run(span);
    await vi.advanceTimersByTimeAsync(1000);
    chrome.runtime.sendMessage = () => { throw new Error("Extension context invalidated."); };
    await vi.advanceTimersByTimeAsync(5000);
    expect((await outcome).success).toBe(false);
    expect(player.calls).toContain("restore");
  });

  it("cancels at once while the player has not started yet", async () => {
    const { controller } = makePlayer(2000);
    const { outcome, cancel } = new SegmentRecordingService(controller).run(span);
    await vi.advanceTimersByTimeAsync(50);
    cancel();
    await vi.advanceTimersByTimeAsync(0);
    expect(await outcome).toMatchObject({ cancelled: true, restored: true });
    expect(sent).not.toContain("stopSegmentRecording");
  });

  it("keeps nothing when cancelled while the clip is being saved", async () => {
    stopDelayMs = 500;
    const { controller } = makePlayer();
    const { outcome, cancel } = new SegmentRecordingService(controller).run(span);
    await vi.advanceTimersByTimeAsync(3200);
    expect(sent).toContain("stopSegmentRecording");
    cancel();
    await vi.advanceTimersByTimeAsync(1000);
    expect(await outcome).toMatchObject({ cancelled: true });
    expect(sent).toContain("discardSegmentClip");
  });

  it("leaves the player at the end after a success when so configured, but still puts back a failure", async () => {
    const ok = makePlayer();
    const done = new SegmentRecordingService(ok.controller).run({ ...span, restorePosition: false });
    await vi.advanceTimersByTimeAsync(4000);
    await done.outcome;
    expect(ok.player.calls).not.toContain("restore");

    const bad = makePlayer();
    const failed = new SegmentRecordingService(bad.controller).run({ ...span, restorePosition: false });
    await vi.advanceTimersByTimeAsync(500);
    failed.cancel();
    await vi.advanceTimersByTimeAsync(0);
    await failed.outcome;
    expect(bad.player.calls).toContain("restore");
  });
});
