import { StorageService } from "./storageService.ts";
import { StabburClient } from "./StabburClient.ts";
import { CaptureOutboxEntry, OutboxCounts } from "../types/outbox.ts";
import { CreateCaptureParams } from "../types/stabbur.ts";

const OUTBOX_KEY = "captureOutbox";

export class OutboxService {
  constructor(
    private readonly storageService: StorageService = new StorageService(),
    private readonly stabburClient: StabburClient = new StabburClient(),
  ) {}

  private async getEntries(): Promise<CaptureOutboxEntry[]> {
    return (await this.storageService.get<CaptureOutboxEntry[]>(OUTBOX_KEY, "local")) ?? [];
  }

  private async setEntries(entries: CaptureOutboxEntry[]): Promise<void> {
    return this.storageService.set(OUTBOX_KEY, entries, "local");
  }

  public async enqueue(params: CreateCaptureParams): Promise<void> {
    const entries = await this.getEntries();
    entries.push({
      id: params.id,
      params,
      status: "pending",
      attempts: 0,
      createdAt: Date.now(),
    });
    await this.setEntries(entries);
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
  public async flushAll(): Promise<void> {
    const entries = await this.getEntries();
    if (entries.length === 0) return;

    const remaining: CaptureOutboxEntry[] = [];
    for (const entry of entries) {
      try {
        await this.stabburClient.createCapture(entry.params);
        // Succeeded (or was a safe replay) — drop from the outbox.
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
  }
}
