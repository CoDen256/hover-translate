export type NoteType = "word" | "expression" | "listening" | "pronunciation" | "grammar";
export type NoteOrigin = "manual" | "capture" | "import";
export type NoteStatus = "draft" | "ready";

export interface NoteTranslation {
  lang: string;
  text: string;
}

// senses.py's shared shape, also written by stabbur's own
// `_serialize_public`/`_serialize_authoring` (routes/notes.py): one
// `{definition?, complement?, labels?, examples?}` per sense, `definition`
// keyed by language (`{nb?: [str], en?: [str], de?: [str]}`, never a joined
// string — sense-synonym-lists SY1).
export interface StabburSense {
  definition?: Record<string, string[]>;
  complement?: string;
  labels?: string[];
  examples?: Array<Record<string, string>>;
}

// notes-additional-features NA5/D175: a word note's alternative spellings.
export interface StabburVariant {
  headword: string;
  inflections: Record<string, unknown>;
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
  // stabbur-senses-model SM8: `headword` replaced `lemma`, values kept.
  headword: string | null;
  inflections: Record<string, unknown>;
  // stabbur-senses-model SM1/SM3: `examples: string[]` was replaced by
  // `senses[].examples` and `unsorted_examples` — a flat `examples`/`context_text`
  // field no longer exists on a note (a capture's own `context_text` is
  // provenance on the CAPTURE, not the note — see StabburCapture below).
  senses: StabburSense[];
  variants: StabburVariant[];
  unsorted_examples: Array<Record<string, string>>;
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
  // smia-api-realignment: `examples: string[]` is RETIRED — the authoring
  // API rejects it outright (stabbur-senses-model SM1/SM3). A hand-authored
  // context sentence now lands in `unsorted_examples`, the same shape
  // `/api/captures` itself folds a capture's own context_text into.
  unsorted_examples?: Array<Record<string, string>>;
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
  // segment-recording 4.1: a not-yet-uploaded AudioOutboxService entry id.
  // Resolved — uploaded, and replaced by `audio_blob` — by
  // OutboxService.flushAll() before the params ever reach StabburClient;
  // stabbur itself never sees this field.
  pending_audio_outbox_id?: string;
}

export class StabburNotConfiguredError extends Error {
  constructor() {
    super("stabbur is not configured — set a backend host and stabbur token in Settings.");
    this.name = "StabburNotConfiguredError";
  }
}
