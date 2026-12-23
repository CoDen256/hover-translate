import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { VideoController } from "../core/videoController.ts";
import type { ISiteAdapter } from "../../common/adapters/ISiteAdapter.ts";

let captionText = "";
function fakeSiteAdapter(): ISiteAdapter {
  return { captionSegmentSelector: ".caption" } as unknown as ISiteAdapter;
}

function fakeVideoController(getMs: () => number): VideoController {
  return {
    get currentTimeMs() { return getMs(); },
  } as unknown as VideoController;
}

beforeEach(() => {
  captionText = "";
  (globalThis as unknown as { document: unknown }).document = {
    querySelectorAll: () => (captionText ? [{ textContent: captionText }] : []),
    body: {},
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  };
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("CueTrackerService", () => {
  it("returns the real prev/next neighbours for an ordinary, uninterrupted sequence", async () => {
    const { CueTrackerService } = await import("./cueTrackerService.ts");
    let videoMs = 0;
    const service = new CueTrackerService(fakeSiteAdapter(), fakeVideoController(() => videoMs));

    videoMs = 0; captionText = "A"; service.getActiveSpan();
    videoMs = 2000; captionText = "B"; service.getActiveSpan();
    videoMs = 4000; captionText = "C"; service.getActiveSpan();
    videoMs = 6000; captionText = ""; service.getActiveSpan();

    const { prev, next } = service.getNeighbours(2000); // the cue "B" started at 2000
    expect(prev?.text).toBe("A");
    expect(next?.text).toBe("C");
  });

  it("drops tracked history across a seek, so neighbours never bridge a discontinuity", async () => {
    const { CueTrackerService } = await import("./cueTrackerService.ts");
    let videoMs = 0;
    let wallMs = 0;
    vi.spyOn(Date, "now").mockImplementation(() => wallMs);
    const service = new CueTrackerService(fakeSiteAdapter(), fakeVideoController(() => videoMs));

    wallMs = 0; videoMs = 0; captionText = "A"; service.getActiveSpan();
    wallMs = 1000; videoMs = 1000; captionText = "B"; service.getActiveSpan(); // ordinary 1s of playback

    // A seek: video time jumps far more than the ~50ms of real time that
    // passed — exactly the kind of jump `add next`'s own re-seek, or the
    // operator scrubbing, produces.
    wallMs = 1050; videoMs = 50_000; captionText = "Z";
    const active = service.getActiveSpan();
    expect(active?.text).toBe("Z");

    const { prev, next } = service.getNeighbours(50_000);
    expect(prev).toBeNull();
    expect(next).toBeNull();
  });

  /** Plays [text, startMs] cues back to back, at real speed. */
  async function watch() {
    const { CueTrackerService } = await import("./cueTrackerService.ts");
    const clock = { video: 0, wall: 0 };
    vi.spyOn(Date, "now").mockImplementation(() => clock.wall);
    const service = new CueTrackerService(fakeSiteAdapter(), fakeVideoController(() => clock.video));
    const at = (videoMs: number, wallMs: number, text: string) => {
      clock.video = videoMs; clock.wall = wallMs; captionText = text;
      return service.getActiveSpan();
    };
    return { service, at };
  }

  it("does not mistake a long pause for a seek", async () => {
    const { service, at } = await watch();
    at(1000, 1000, "A");
    at(3000, 3000, "B");
    at(4500, 4500, "B");
    // The operator reads the paused line for half a minute.
    expect(at(4500, 34_500, "B")?.startMs).toBe(3000);
    expect(service.getNeighbours(3000).prev?.text).toBe("A");
  });

  it("knows the next cue, and the exact end, after going back over a watched line", async () => {
    const { service, at } = await watch();
    at(1000, 1000, "A");
    at(3000, 3000, "B");
    at(5000, 5000, "C");
    at(7000, 7000, "D");
    expect(at(3800, 7100, "B")).toEqual({ text: "B", startMs: 3000, endMs: 5000, exact: true });
    const { prev, next } = service.getNeighbours(3000);
    expect(prev).toMatchObject({ text: "A", startMs: 1000, endMs: 3000 });
    expect(next).toMatchObject({ text: "C", startMs: 5000, endMs: 7000 });
  });

  it("still knows the neighbours after the lines are replayed slightly off", async () => {
    const { service, at } = await watch();
    at(1000, 1000, "A");
    at(3000, 3000, "B");
    at(5000, 5000, "C");
    at(7000, 7000, "D");
    at(1500, 7100, "A");
    at(3020, 8620, "B");
    at(5030, 10_630, "C");
    expect(at(3800, 10_700, "B")).toMatchObject({ startMs: 3000, endMs: 5000 });
    expect(service.getNeighbours(3000)).toMatchObject({ prev: { text: "A" }, next: { text: "C" } });
  });

  it("keeps two cues apart when one starts with the other", async () => {
    const { at } = await watch();
    at(1000, 1000, "Nei.");
    at(2000, 2000, "");
    expect(at(2300, 2300, "Nei. Vent!")).toMatchObject({ text: "Nei. Vent!", startMs: 2300 });
  });

  it("treats a caption that types itself out as one cue", async () => {
    const { at } = await watch();
    at(1000, 1000, "det");
    at(1300, 1300, "det er");
    expect(at(1600, 1600, "det er kaldt")).toMatchObject({ text: "det er kaldt", startMs: 1000 });
  });
});
