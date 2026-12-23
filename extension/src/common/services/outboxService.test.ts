import { describe, expect, it, vi } from "vitest";
import { OutboxService } from "./outboxService.ts";
import { StorageService } from "./storageService.ts";
import { StabburClient } from "./StabburClient.ts";
import { AudioOutboxService } from "./audioOutboxService.ts";
import { CreateCaptureParams } from "../types/stabbur.ts";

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
    expect(stabburClient.createCapture).toHaveBeenCalledWith(expect.objectContaining({ id: "capture-1" }), expect.anything());
    expect(stabburClient.createCapture).toHaveBeenCalledWith(expect.objectContaining({ id: "capture-2" }), expect.anything());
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

    expect(stabburClient.createCapture).toHaveBeenCalledWith(expect.objectContaining({ id: "capture-late" }), expect.anything());
  });

  // Chrome can kill the worker while a request hangs, so a capture must be on
  // disk before anything waits for the network.
  it("stores a capture at once while a flush hangs on an unresponsive stabbur", async () => {
    const storageService = makeFakeStorageService();
    let release: () => void = () => undefined;
    const createCapture = vi.fn()
      .mockImplementationOnce(() => new Promise((_, reject) => { release = () => reject(new Error("timed out")); }))
      .mockResolvedValue({});
    const service = new OutboxService(
      storageService,
      { createCapture } as unknown as StabburClient,
      { get: vi.fn(), remove: vi.fn() } as unknown as AudioOutboxService,
    );
    await service.enqueue(makeParams("old"));
    const hung = service.flushAll();
    await service.enqueue(makeParams("new"));
    expect(await service.has("new")).toBe(true);

    // Asked for mid-flush, it resolves only once "new" was really attempted.
    const second = service.flushAll();
    release();
    await Promise.all([hung, second]);
    expect(await service.has("new")).toBe(false);
    expect(await service.has("old")).toBe(false);
  });
});
