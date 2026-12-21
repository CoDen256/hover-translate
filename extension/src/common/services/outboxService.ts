import { StorageService } from "./storageService.ts";
import { StabburClient } from "./StabburClient.ts";
import { AudioOutboxService } from "./audioOutboxService.ts";
import { CaptureOutboxEntry, OutboxCounts } from "../types/outbox.ts";
import { CreateCaptureParams } from "../types/stabbur.ts";

const OUTBOX_KEY = "captureOutbox";

export class OutboxService {
  constructor(
    private readonly storageService: StorageService = new StorageService(),
    private readonly stabburClient: StabburClient = new StabburClient(),
    private readonly audioOutboxService: AudioOutboxService = new AudioOutboxService(),
  ) {}

  // fix-loop-round-3: `enqueue` and `flushAll` are each a read-modify-write
  // over the SAME `captureOutbox` storage key, spanning multiple `await`
  // points (including, inside `flushAll`, a full network round trip per
  // entry). Two such cycles running concurrently — e.g. `flushAll()` fired
  // from this service worker's own startup alongside an `enqueueCapture`
  // message arriving in the same tick, or two captures sent in quick
  // succession — race on that single key: whichever finishes its
  // `setEntries()` LAST wins and silently overwrites whatever the other
  // wrote, discarding a capture with no error and no trace (a lost-update
  // bug, not a network failure — it reproduces with the real backend
  // perfectly reachable, which is why driving the classes one at a time in
  // isolation never surfaces it). `serialize` forces every `enqueue`/
  // `flushAll` call through one FIFO chain so no two ever overlap.
  private queue: Promise<unknown> = Promise.resolve();

  private serialize<T>(run: () => Promise<T>): Promise<T> {
    const result = this.queue.then(run, run);
    // Always resolve the chain itself (even on failure) so one rejected
    // call doesn't wedge every call queued after it.
    this.queue = result.then(() => undefined, () => undefined);
    return result;
  }

  private async getEntries(): Promise<CaptureOutboxEntry[]> {
    return (await this.storageService.get<CaptureOutboxEntry[]>(OUTBOX_KEY, "local")) ?? [];
  }

  private async setEntries(entries: CaptureOutboxEntry[]): Promise<void> {
    return this.storageService.set(OUTBOX_KEY, entries, "local");
  }

  public enqueue(params: CreateCaptureParams): Promise<void> {
    return this.serialize(async () => {
      const entries = await this.getEntries();
      entries.push({
        id: params.id,
        params,
        status: "pending",
        attempts: 0,
        createdAt: Date.now(),
      });
      await this.setEntries(entries);
    });
  }

  public async has(id: string): Promise<boolean> {
    const entries = await this.getEntries();
    return entries.some((e) => e.id === id);
  }

  public async getCounts(): Promise<OutboxCounts> {
    const entries = await this.getEntries();
    return {
      pending: entries.filter((e) => e.status === "pending").length,
      failed: entries.filter((e) => e.status === "failed").length,
    };
  }

  /**
   * Attempts every queued entry once, in order. A capture's id is reused on
   * every attempt (D9/task 12.4) — stabbur's `POST /api/captures` resolves
   * a replay by id and returns the already-created capture+note rather than
   * creating a second one, so a retry after a lost response is safe.
   */
  /**
   * segment-recording 4.1: a capture carrying a not-yet-uploaded recording
   * resolves that reference to an uploaded `audio_blob` here, in the same
   * flush loop as every other capture — so an unreachable stabbur delays
   * the audio exactly as it delays the capture, rather than losing it or
   * needing a second delivery path. The resolved entry is removed from the
   * audio outbox only once the WHOLE capture (not just the upload) has
   * succeeded, so a createCapture failure leaves the audio outbox entry in
   * place for the next flush to try again.
   */
  private async resolvePendingAudio(params: CreateCaptureParams): Promise<CreateCaptureParams> {
    const pendingId = params.pending_audio_outbox_id;
    if (!pendingId) return params;
    const rest: CreateCaptureParams = { ...params };
    delete rest.pending_audio_outbox_id;

    const entry = await this.audioOutboxService.get(pendingId);
    if (!entry) {
      // The local recording is gone (e.g. storage was cleared) — send the
      // capture without it rather than failing it forever (audio is
      // strictly additive, never gating — segment-recording S6).
      return rest;
    }
    const { sha256 } = await this.stabburClient.uploadBlob(entry.audio);
    return { ...rest, audio_blob: sha256, audio_sel_ms: params.audio_sel_ms ?? [0, entry.durationMs] };
  }

  public flushAll(): Promise<void> {
    return this.serialize(async () => {
      const entries = await this.getEntries();
      if (entries.length === 0) return;

      const remaining: CaptureOutboxEntry[] = [];
      for (const entry of entries) {
        const pendingAudioId = entry.params.pending_audio_outbox_id;
        try {
          const resolvedParams = await this.resolvePendingAudio(entry.params);
          await this.stabburClient.createCapture(resolvedParams);
          // Succeeded (or was a safe replay) — drop from the outbox, and from
          // the audio outbox too, now that it has actually been delivered.
          if (pendingAudioId) await this.audioOutboxService.remove(pendingAudioId);
        } catch (error) {
          remaining.push({
            ...entry,
            status: "failed",
            attempts: entry.attempts + 1,
            lastError: error instanceof Error ? error.message : "capture failed",
          });
        }
      }

      await this.setEntries(remaining);
    });
  }
}
