export type NoteType = "word" | "expression" | "listening" | "pronunciation" | "grammar";
export type NoteOrigin = "manual" | "capture" | "import";
export type NoteStatus = "draft" | "ready";

export interface NoteTranslation {
  lang: string;
  text: string;
}

export interface StabburNote {
  id: string;
  created_at: string;
  updated_at?: string;
  capture_id: string | null;
  type: NoteType;
  source_lang: string;
  text: string;
  translations: NoteTranslation[];
  transcription: string | null;
  pos: string | null;
  lemma: string | null;
  inflections: Record<string, unknown>;
  context_text: string | null;
  audio_blob: string | null;
  audio_sel_ms: [number, number] | null;
  grammar_rule_id: string | null;
  status: NoteStatus;
  origin?: NoteOrigin;
}

export interface CaptureSource {
  web?: string;
  title?: string;
  youtube?: string;
  cueStartMs?: number;
  cueEndMs?: number;
  url?: string;
}

export interface StabburCapture {
  id: string;
  created_at: string;
  selected_text: string;
  context_text: string | null;
  translations: NoteTranslation[];
  source: CaptureSource;
  audio_blob: string | null;
  audio_sel_ms: [number, number] | null;
}

export interface CreateNoteParams {
  type: NoteType;
  source_lang: string;
  text: string;
  translations?: NoteTranslation[];
  // One hand-authored sentence of context, sent as the note's first (and
  // only) example — /api/notes has no context_text field of its own
  // (design D-capture-and-tooltip-ux task 3.2).
  examples?: string[];
}

export interface CreateCaptureParams {
  id: string;
  selected_text: string;
  source: CaptureSource;
  type?: NoteType;
  source_lang?: string;
  translations?: NoteTranslation[];
  context_text?: string;
  audio_blob?: string;
  audio_sel_ms?: [number, number];
}

export class StabburNotConfiguredError extends Error {
  constructor() {
    super("stabbur is not configured — set a backend host and stabbur token in Settings.");
    this.name = "StabburNotConfiguredError";
  }
}
