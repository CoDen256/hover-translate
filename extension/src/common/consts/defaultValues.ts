import { Settings, TooltipTheme } from "../types/settings.ts";
import { SURFACE_TEXT_SIZE, SURFACE_WIDTH } from "../ui/surfaceSizing.ts";

export const defaultSettings: Settings = {
  sourceLanguageCode: "nb",
  machineTranslation: {
    enabled: true,
    providers: ["google"],
    targetLanguages: ["en"],
  },
  // Off by default: a fresh install and a migrated one both land on exactly
  // today's behaviour (smia-api-realignment SA2) until the operator opts in.
  dictionary: {
    enabled: false,
    providers: [],
    targetLanguages: ["en"],
  },
  maxCandidatesPerCell: 0,
  autoPause: true,
  replaySeconds: 3,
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