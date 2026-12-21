import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { VideoController } from "../core/videoController.ts";
import type { ISiteAdapter } from "../../common/adapters/ISiteAdapter.ts";

/**
 * segment-recording fix-loop-round-1 (T-08/T-09): the tester found `add
 * next` jumping the out point +67.8s to an unrelated cue, and `add prev`
 * producing an inverted span (IN after OUT). Both traced to
 * `getNeighbours()` trusting array-adjacency as time-adjacency, which a
 * seek (the operator scrubbing, or the panel's own `add next`/`add prev`
 * re-seeking mid-session) breaks. These tests cover the two-part fix:
 * `sample()` drops stale history across a seek discontinuity, and
 * `getNeighbours()` never surfaces a neighbour that isn't actually
 * adjacent in time, even if some other path put one in the sequence.
 */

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

  it("rejects a neighbour that fails the in-time-order sanity check, even if present in the raw sequence", async () => {
    const { CueTrackerService } = await import("./cueTrackerService.ts");
    const service = new CueTrackerService(fakeSiteAdapter(), fakeVideoController(() => 0));

    // White-box: simulate a corrupted record directly — a "prev" entry
    // whose end is AFTER the current cue's start, which is exactly the
    // shape that produced the reported `IN 0:55.0 > OUT 0:47.3` inversion.
    (service as unknown as { sequence: unknown[] }).sequence = [
      { text: "stale", startMs: 10_000, endMs: 12_000 }, // ends AFTER current starts — invalid "prev"
      { text: "current", startMs: 5_000, endMs: 7_000 },
      { text: "next", startMs: 7_000, endMs: 9_000 }, // a genuinely valid "next"
    ];

    const { prev, next } = service.getNeighbours(5_000);
    expect(prev).toBeNull();
    expect(next?.text).toBe("next");
  });
});
