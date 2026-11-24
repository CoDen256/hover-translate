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

export type TooltipSize = "small" | "medium" | "large";

export interface TooltipTheme {
  size: TooltipSize;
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