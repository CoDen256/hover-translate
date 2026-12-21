import { describe, expect, it } from "vitest";
import { ISiteAdapter } from "../../common/adapters/ISiteAdapter.ts";
import type { VideoController as VideoControllerType } from "./videoController.ts";

// videoController.ts imports the content-script `state` singleton, which
// talks to chrome.storage as a side effect of module load — a stub is all
// this test needs, since none of the paths under test here touch `state`.
(globalThis as unknown as { chrome: unknown }).chrome = {
  storage: {
    sync: { get: (_key: unknown, cb: (result: Record<string, unknown>) => void) => cb({}) },
    local: { get: (_key: unknown, cb: (result: Record<string, unknown>) => void) => cb({}) },
    onChanged: { addListener: () => undefined },
  },
  runtime: { lastError: undefined },
};
(globalThis as unknown as { document: unknown }).document = {
  querySelector: () => null,
};

const { VideoController } = await import("./videoController.ts");

/**
 * segment-recording task 1.4: "verify the restore against both starting
 * states (playing, paused) before building anything on top of it." A real
 * <video> is a jsdom dependency this package doesn't otherwise need, so
 * this is a minimal fake implementing exactly what VideoController touches
 * — enough to prove the restore logic itself, independent of a DOM.
 */
class FakeVideoElement {
  public currentTime = 0;
  public paused = true;
  public playCalls = 0;
  public pauseCalls = 0;
  private listeners = new Map<string, Set<() => void>>();

  public play(): Promise<void> {
    this.playCalls += 1;
    this.paused = false;
    return Promise.resolve();
  }

  public pause(): void {
    this.pauseCalls += 1;
    this.paused = true;
  }

  public addEventListener(type: string, listener: () => void): void {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type)!.add(listener);
  }

  public removeEventListener(type: string, listener: () => void): void {
    this.listeners.get(type)?.delete(listener);
  }
}

function controllerWith(video: FakeVideoElement): VideoControllerType {
  const adapter: Partial<ISiteAdapter> = {
    getVideoElement: () => video as unknown as HTMLVideoElement,
  };
  return new VideoController(adapter as ISiteAdapter);
}

describe("VideoController playback-state restore (segment-recording S4)", () => {
  it("restores a PLAYING starting state after a seek elsewhere", async () => {
    const video = new FakeVideoElement();
    video.currentTime = 42;
    video.paused = false;
    const controller = controllerWith(video);

    const saved = controller.capturePlaybackState();
    expect(saved).toEqual({ currentTimeSeconds: 42, paused: false });

    controller.seekTo(5);
    expect(video.currentTime).toBe(5);

    await controller.restorePlaybackState(saved!);
    expect(video.currentTime).toBe(42);
    expect(video.paused).toBe(false);
    expect(video.playCalls).toBeGreaterThan(0);
  });

  it("restores a PAUSED starting state after a seek elsewhere", async () => {
    const video = new FakeVideoElement();
    video.currentTime = 17;
    video.paused = true;
    const controller = controllerWith(video);

    const saved = controller.capturePlaybackState();
    expect(saved).toEqual({ currentTimeSeconds: 17, paused: true });

    controller.seekTo(90);
    await controller.restorePlaybackState(saved!);

    expect(video.currentTime).toBe(17);
    expect(video.paused).toBe(true);
    // A paused restore must not resume playback.
    expect(video.playCalls).toBe(0);
  });

  it("returns null with no video element, rather than throwing", () => {
    const adapter: Partial<ISiteAdapter> = { getVideoElement: () => null };
    const controller = new VideoController(adapter as ISiteAdapter);
    expect(controller.capturePlaybackState()).toBeNull();
    expect(controller.hasVideo()).toBe(false);
  });
});
