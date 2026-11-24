import { Settings, TooltipTheme } from "../types/settings.ts";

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

export const defaultTooltipTheme: TooltipTheme = {
  size: "medium",
};