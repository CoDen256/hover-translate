import { describe, expect, it, vi } from "vitest";
import { OutboxService } from "./outboxService.ts";
import { StorageService } from "./storageService.ts";
import { StabburClient } from "./StabburClient.ts";
import { AudioOutboxService } from "./audioOutboxService.ts";
import { CreateCaptureParams } from "../types/stabbur.ts";

/**
 * fix-loop-round-3 (T-26 root cause): `enqueue()` and `flushAll()` are each
 * a read-modify-write over the single `captureOutbox` storage key. Without
 * serialization, two overlapping calls race: whichever finishes its final
 * write last silently overwrites the other's, dropping a capture with no
 * error anywhere — reachable backend or not. This fakes `chrome.storage`
 * with a real microtask-queued read/write (so two in-flight calls actually
 * interleave, the way they do in a live service worker) to prove the fix:
 * every entry enqueued across overlapping calls survives.
 */
function makeFakeStorageService() {
  const store: Record<string, unknown> = {};
  const storageService = new StorageService();
  // Replace the two methods OutboxService actually calls with a fake that
  // still goes through a microtask (`Promise.resolve().then(...)`) so
  // concurrent callers interleave exactly like real chrome.storage calls do,
  // instead of running fully synchronously end-to-end.
  vi.spyOn(storageService, "get").mockImplementation(async (key: string | null) => {
    await Promise.resolve();
    return (store[key as string] as never) ?? null;
  });
  vi.spyOn(storageService, "set").mockImplementation(async (key: string, value: unknown) => {
    await Promise.resolve();
    store[key] = value;
  });
  return storageService;
}

function makeParams(id: string): CreateCaptureParams {
  return {
    id,
    selected_text: id,
    source: { web: "https://example.com" },
    type: "word",
    source_lang: "no",
  } as CreateCaptureParams;
}

describe("OutboxService — concurrent enqueue/flushAll", () => {
  it("never loses a capture to a concurrent enqueue+flush race", async () => {
    const storageService = makeFakeStorageService();
    // A slow but always-succeeding stabbur so flushAll's network step also
    // spans a real await, like the live background relay does.
    const stabburClient = { createCapture: vi.fn().mockResolvedValue({}) } as unknown as StabburClient;
    const audioOutboxService = { get: vi.fn(), remove: vi.fn() } as unknown as AudioOutboxService;
    const service = new OutboxService(storageService, stabburClient, audioOutboxService);

    // Mirrors CaptureOutboxBackgroundService.handleMessage's own chain for
    // two captures "sent" back to back, before the first has finished.
    const send = (id: string) => service.enqueue(makeParams(id)).then(() => service.flushAll());

    await Promise.all([send("capture-1"), send("capture-2")]);

    expect(stabburClient.createCapture).toHaveBeenCalledTimes(2);
    expect(stabburClient.createCapture).toHaveBeenCalledWith(expect.objectContaining({ id: "capture-1" }));
    expect(stabburClient.createCapture).toHaveBeenCalledWith(expect.objectContaining({ id: "capture-2" }));
  });

  it("does not lose a pending entry to a flushAll started before it was enqueued", async () => {
    const storageService = makeFakeStorageService();
    const stabburClient = { createCapture: vi.fn().mockResolvedValue({}) } as unknown as StabburClient;
    const audioOutboxService = { get: vi.fn(), remove: vi.fn() } as unknown as AudioOutboxService;
    const service = new OutboxService(storageService, stabburClient, audioOutboxService);

    // Mirrors CaptureOutboxBackgroundService's own unawaited startup flush
    // racing a message-triggered enqueue that arrives in the same tick.
    const startupFlush = service.flushAll();
    const enqueued = service.enqueue(makeParams("capture-late"));
    await Promise.all([startupFlush, enqueued]);
    await service.flushAll();

    expect(stabburClient.createCapture).toHaveBeenCalledWith(expect.objectContaining({ id: "capture-late" }));
  });
});
