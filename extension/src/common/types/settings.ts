// smia-api-realignment SA2: machine translation and dictionary are two
// independently configured lookups — each its own enable toggle, ordered
// provider selection and ordered target-language set. Turning one off
// requests nothing for it (its own `targetLanguages` stop mattering); with
// `dictionary.enabled: false` the tooltip is exactly what it was before this
// kind existed.
//
// A dictionary lookup's `targetLanguages` is NOT a `lang_to` sent to the
// service — `/definitions` takes a single `lang` (the language of the
// hovered word, `sourceLanguageCode`) and returns an entry's explanation in
// every language the provider holds. Here `targetLanguages` instead picks
// which of those explanation languages are rendered as a chip for that
// entry — still "no cross-product between the two kinds" (SA-13), just
// resolved client-side rather than by varying the request.
export interface LookupKindSettings {
  enabled: boolean;
  // Ordered smia provider keys (display order, not priority — D2).
  providers: string[];
  // Ordered target language codes (display order).
  targetLanguages: string[];
}

// segment-recording: the pad is recorded but never selected by default (S3);
// the hard cap is the one safety rail against a runaway wall-clock take (S5).
export interface SegmentRecordingSettings {
  padBeforeSeconds: number;
  padAfterSeconds: number;
  hardCapSeconds: number;
  // What the selection defaults to once a take completes — "cue" is the
  // load-bearing S3 default; "full" offers the whole padded take instead.
  defaultSelection: "cue" | "full";
  // Scenario "No cue is known" (segment-recording spec): "hide" offers no
  // segment recording at all (the spec's own default); "manual" offers it
  // anyway, seeded from the current playback position instead of a cue.
  noCueFallback: "hide" | "manual";
  restorePosition: boolean;
  // Whether the tab plays the take out loud while it records. Possible
  // because chrome.tabCapture already silences the tab's own output once
  // captured (tabAudioRecorderService/offscreen.ts) — the only question is
  // whether the offscreen document's monitor <audio> re-pipes it back out.
  muteDuringTake: boolean;
}

export interface Settings {
  // smia's /translations requires `from` and has no `auto` — a concrete
  // code, never "auto" (D-smia-translation).
  sourceLanguageCode: string;
  machineTranslation: LookupKindSettings;
  dictionary: LookupKindSettings;
  // Caps how many candidates a single matrix cell shows (e.g. dict.cc can
  // return many senses for one word). 0 means no limit.
  maxCandidatesPerCell: number;
  autoPause: boolean;
  replaySeconds: number;
  alwaysMultipleSelection: boolean;
  showNotifications: boolean;
  segmentRecording: SegmentRecordingSettings;
}

// The named size steps an earlier version offered. Kept only so a stored
// value in that shape can be recognised and mapped onto its px equivalent
// (sizing-and-surface-fixes T4) — nothing new is ever written in this shape.
export type LegacyTooltipSize = "small" | "medium" | "large";

export interface LegacyNamedSizeTooltipTheme {
  size: LegacyTooltipSize;
}

// The four appearance values that remain (sizing-and-surface-fixes D1): a
// text size and a width per surface, each a px number within a defined
// range. Text size is applied verbatim as the surface's base font-size; the
// surface's unitless scale is derived from it (see common/ui/surfaceSizing).
export interface TooltipTheme {
  tooltipTextSize: number;
  tooltipWidth: number;
  noteTextSize: number;
  noteWidth: number;
}

// The pre-capture-and-tooltip-ux shape, kept only so a stored legacy value
// can be recognised and discarded rather than migrated (design D1/T6).
export interface LegacyTooltipTheme {
  useYouTubeSettings: boolean;
  fontFamily: string;
  fontColor: string;
  fontSize: string;
  backgroundColor: string;
  backgroundOpacity: string;
  characterEdgeStyle: string;
  fontOpacity: string;
}