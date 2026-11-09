export type RecordingStatus = "sent" | "queued" | "failed";
export type RecordingAction = "captured" | "assigned";

export interface RecordingHistoryEntry {
  id: string;
  createdAt: number;
  durationMs: number | null;
  tabTitle: string;
  tabUrl: string;
  status: RecordingStatus;
  action: RecordingAction;
  // The blob's content hash once uploaded — answers "I can't find this via
  // GET because I don't know the sha256" directly: it's shown in the UI.
  sha256?: string;
  noteId?: string;
  errorMessage?: string;
}
