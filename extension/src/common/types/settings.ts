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

export interface TooltipTheme {
  useYouTubeSettings: boolean;
  fontFamily: string;
  fontColor: string;
  fontSize: string;
  backgroundColor: string;
  backgroundOpacity: string;
  characterEdgeStyle: string;
  fontOpacity: string;
}