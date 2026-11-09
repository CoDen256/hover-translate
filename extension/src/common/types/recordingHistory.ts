export type RecordingStatus = "sent" | "queued" | "failed";

export interface RecordingHistoryEntry {
  id: string; // same id as the resulting capture, so it's traceable into stabbur
  createdAt: number;
  durationMs: number | null;
  tabTitle: string;
  tabUrl: string;
  status: RecordingStatus;
  errorMessage?: string;
}
