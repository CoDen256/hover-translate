import { StorageService } from "./storageService.ts";
import { RecordingHistoryEntry } from "../types/recordingHistory.ts";

const HISTORY_KEY = "audioRecordingHistory";
const MAX_ENTRIES = 50;

// A local, always-visible log of every "keep" attempt — so "where did my
// recording go?" has an answer in the popup, independent of whether it's
// since succeeded in stabbur, failed, or is still queued in the outbox.
export class RecordingHistoryService {
  constructor(
    private readonly storageService: StorageService = new StorageService(),
  ) {}

  public async add(entry: RecordingHistoryEntry): Promise<void> {
    const history = (await this.storageService.get<RecordingHistoryEntry[]>(HISTORY_KEY, "local")) ?? [];
    history.unshift(entry);
    if (history.length > MAX_ENTRIES) history.length = MAX_ENTRIES;
    await this.storageService.set(HISTORY_KEY, history, "local");
  }

  public async getAll(): Promise<RecordingHistoryEntry[]> {
    return (await this.storageService.get<RecordingHistoryEntry[]>(HISTORY_KEY, "local")) ?? [];
  }
}
