import { CreateCaptureParams } from "./stabbur.ts";

export type OutboxEntryStatus = "pending" | "failed";

export interface CaptureOutboxEntry {
  // Reused on every retry (D9) — the idempotency key stabbur resolves a
  // replayed /api/captures POST against, so a lost-response retry never
  // mints a duplicate note.
  id: string;
  params: CreateCaptureParams;
  status: OutboxEntryStatus;
  attempts: number;
  lastError?: string;
  createdAt: number;
}

export interface OutboxCounts {
  pending: number;
  failed: number;
}

// Scaffold for task 13's recorder: raw, not-yet-uploaded audio bytes live
// here (IndexedDB — chrome.storage cannot hold megabytes of recording,
// D9), keyed by the same client-generated capture id. Once POST /blobs
// resolves a sha256 for an entry, its CaptureOutboxEntry.params.audio_blob
// is set and it flushes through the ordinary capture outbox above.
export interface AudioOutboxEntry {
  id: string;
  audio: Blob;
  createdAt: number;
}
