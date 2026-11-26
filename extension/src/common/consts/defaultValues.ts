import { Settings, TooltipTheme } from "../types/settings.ts";
import { SURFACE_TEXT_SIZE, SURFACE_WIDTH } from "../ui/surfaceSizing.ts";

export const defaultSettings: Settings = {
  sourceLanguageCode: "nb",
  providers: ["google"],
  targetLanguages: ["en"],
  maxCandidatesPerCell: 0,
  autoPause: true,
  replaySeconds: 3,
  leftClickAction: "save-to-dictionary",
  alwaysMultipleSelection: false,
  showNotifications: true,
};

// 13px / 400px for both surfaces — exactly what the two surfaces rendered
// at before the controls existed (sizing-and-surface-fixes D1, S3).
export const defaultTooltipTheme: TooltipTheme = {
  tooltipTextSize: SURFACE_TEXT_SIZE.default,
  tooltipWidth: SURFACE_WIDTH.default,
  noteTextSize: SURFACE_TEXT_SIZE.default,
  noteWidth: SURFACE_WIDTH.default,
};