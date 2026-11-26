export type LeftClickAction = "nothing" | "copy-original" | "copy-translation" | "save-to-dictionary";

export interface Settings {
  // smia's /translations requires `from` and has no `auto` — a concrete
  // code, never "auto" (D-smia-translation).
  sourceLanguageCode: string;
  // Ordered smia provider keys (display order, not priority — D2). The
  // tooltip renders providers[] x targetLanguages[] as a matrix.
  providers: string[];
  // Ordered target language codes (display order).
  targetLanguages: string[];
  // Caps how many candidates a single matrix cell shows (e.g. dict.cc can
  // return many senses for one word). 0 means no limit.
  maxCandidatesPerCell: number;
  autoPause: boolean;
  replaySeconds: number;
  leftClickAction: LeftClickAction;
  alwaysMultipleSelection: boolean;
  showNotifications: boolean;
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