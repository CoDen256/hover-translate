import { StorageService } from "./storageService.ts";
import { StabburClient } from "./StabburClient.ts";
import { AudioOutboxService } from "./audioOutboxService.ts";
import { CaptureOutboxEntry, OutboxCounts } from "../types/outbox.ts";
import { CreateCaptureParams } from "../types/stabbur.ts";

const OUTBOX_KEY = "captureOutbox";
// Chrome kills a service worker whose fetch has had no response for 30s; give
// up just before that, so the failure is recorded instead of lost with it.
const FLUSH_TIMEOUT_MS = 25_000;

export class OutboxService {
  constructor(
    private readonly storageService: StorageService = new StorageService(),
    private readonly stabburClient: StabburClient = new StabburClient(),
    private readonly audioOutboxService: AudioOutboxService = new AudioOutboxService(),
  ) {}

  // `captureOutbox` is one storage key, so every read-modify-write over it
  // goes through this lock — overlapping ones would silently drop a capture.
  // The lock covers STORAGE ONLY, never a network call: `enqueue` must be
  // durable at once, because the service worker can be killed while a flush
  // is still waiting on an unresponsive stabbur.
  private lock: Promise<unknown> = Promise.resolve();
  private flushing: Promise<void> | null = null;
  private nextFlush: Promise<void> | null = null;

  private updateEntries(update: (entries: CaptureOutboxEntry[]) => CaptureOutboxEntry[]): Promise<void> {
    const result = this.lock.then(async () => this.setEntries(update(await this.getEntries())));
    this.lock = result.catch(() => undefined);
    return result;
  }

  private async getEntries(): Promise<CaptureOutboxEntry[]> {
    return (await this.storageService.get<CaptureOutboxEntry[]>(OUTBOX_KEY, "local")) ?? [];
  }

  private async setEntries(entries: CaptureOutboxEntry[]): Promise<void> {
    return this.storageService.set(OUTBOX_KEY, entries, "local");
  }

  public enqueue(params: CreateCaptureParams): Promise<void> {
    return this.updateEntries((entries) => [
      ...entries,
      { id: params.id, params, status: "pending", attempts: 0, createdAt: Date.now() },
    ]);
  }

  /** Audio-outbox ids that belong to a queued capture. They are spoken for:
   *  sending or deleting one elsewhere would strip the capture's audio. */
  public async getClaimedAudioIds(): Promise<Set<string>> {
    const entries = await this.getEntries();
    return new Set(entries.flatMap((e) => e.params.pending_audio_outbox_id ?? []));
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
    const { sha256 } = await this.stabburClient.uploadBlob(entry.audio, FLUSH_TIMEOUT_MS);
    return { ...rest, audio_blob: sha256, audio_sel_ms: params.audio_sel_ms ?? [0, entry.durationMs] };
  }

  /** One flush at a time. A call made during a flush gets a follow-up one,
   *  so by the time it resolves its own entry really has been attempted. */
  public flushAll(): Promise<void> {
    if (!this.flushing) {
      this.flushing = this.flushOnce().finally(() => { this.flushing = null; });
      return this.flushing;
    }
    if (!this.nextFlush) {
      const again = () => {
        this.nextFlush = null;
        return this.flushAll();
      };
      this.nextFlush = this.flushing.then(again, again);
    }
    return this.nextFlush;
  }

  private async flushOnce(): Promise<void> {
    await this.lock;
    for (const entry of await this.getEntries()) {
      const pendingAudioId = entry.params.pending_audio_outbox_id;
      try {
        const resolvedParams = await this.resolvePendingAudio(entry.params);
        await this.stabburClient.createCapture(resolvedParams, FLUSH_TIMEOUT_MS);
      } catch (error) {
        const lastError = error instanceof Error ? error.message : "capture failed";
        await this.updateEntries((entries) => entries.map((e) => (
          e.id === entry.id ? { ...e, status: "failed", attempts: e.attempts + 1, lastError } : e
        )));
        continue;
      }
      await this.updateEntries((entries) => entries.filter((e) => e.id !== entry.id));
      // Only now that the whole capture is delivered. A failed cleanup is not
      // a failed delivery.
      if (pendingAudioId) await this.audioOutboxService.remove(pendingAudioId).catch(() => undefined);
    }
  }
}
