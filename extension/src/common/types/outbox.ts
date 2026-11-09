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

// Raw, not-yet-uploaded recordings — IndexedDB, not chrome.storage, since
// chrome.storage cannot hold megabytes of recording (D9). Kept here,
// unsent, until the operator explicitly reviews (plays back) and either
// sends it as a capture or assigns it directly to an existing note — never
// auto-uploaded the moment recording stops.
export interface AudioOutboxEntry {
  id: string;
  audio: Blob;
  createdAt: number;
  durationMs: number;
  tabTitle: string;
  tabUrl: string;
}
