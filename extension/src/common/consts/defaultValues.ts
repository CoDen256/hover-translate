import { LookupKindSettings, SegmentRecordingSettings, Settings, TooltipTheme } from "../types/settings.ts";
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
  segmentRecording: {
    padBeforeSeconds: 1,
    padAfterSeconds: 1,
    hardCapSeconds: 20,
    defaultSelection: "cue",
    noCueFallback: "hide",
    restorePosition: true,
    muteDuringTake: false,
  },
};

function normalizeLookupKind(raw: unknown, fallback: LookupKindSettings): LookupKindSettings {
  if (!raw || typeof raw !== "object") return fallback;
  const record = raw as Record<string, unknown>;
  return {
    enabled: typeof record.enabled === "boolean" ? record.enabled : fallback.enabled,
    providers: Array.isArray(record.providers)
      ? record.providers.filter((p): p is string => typeof p === "string")
      : fallback.providers,
    targetLanguages: Array.isArray(record.targetLanguages)
      ? record.targetLanguages.filter((l): l is string => typeof l === "string")
      : fallback.targetLanguages,
  };
}

// Accepts anything storage may hold for "settings" — null, undefined, `{}`,
// the pre-v7 shape (top-level providers[]/targetLanguages[]), a partially
// written machineTranslation/dictionary block, or a current, complete
// object — and always returns a shape every reader can dereference three
// levels deep without a guard. Mirrors normalizeTooltipTheme's contract
// (surfaceSizing.ts): a surface must never read a value it cannot render.
// Applied at every read point instead of relying on the one-shot
// `onInstalled` → "update" migration, which is an event that can be missed
// (capture-reliability C1).
export function normalizeSettings(raw: unknown): Settings {
  if (!raw || typeof raw !== "object") return defaultSettings;
  const record = raw as Record<string, unknown>;

  // Pre-v7: a single providers[]/targetLanguages[] pair at the top level,
  // migrated by settingsMigrationsService's migration 7 onto
  // machineTranslation — but only on the onInstalled event, so a stored
  // object in this shape can still reach any reader directly.
  const legacyProviders = Array.isArray(record.providers)
    ? record.providers.filter((p): p is string => typeof p === "string")
    : undefined;
  const legacyTargetLanguages = Array.isArray(record.targetLanguages)
    ? record.targetLanguages.filter((l): l is string => typeof l === "string")
    : undefined;

  const machineTranslationFallback: LookupKindSettings = legacyProviders || legacyTargetLanguages
    ? {
      enabled: true,
      providers: legacyProviders?.length ? legacyProviders : defaultSettings.machineTranslation.providers,
      targetLanguages: legacyTargetLanguages?.length
        ? legacyTargetLanguages
        : defaultSettings.machineTranslation.targetLanguages,
    }
    : defaultSettings.machineTranslation;

  return {
    sourceLanguageCode: typeof record.sourceLanguageCode === "string"
      ? record.sourceLanguageCode
      : defaultSettings.sourceLanguageCode,
    machineTranslation: normalizeLookupKind(record.machineTranslation, machineTranslationFallback),
    dictionary: normalizeLookupKind(record.dictionary, defaultSettings.dictionary),
    maxCandidatesPerCell: typeof record.maxCandidatesPerCell === "number"
      ? record.maxCandidatesPerCell
      : defaultSettings.maxCandidatesPerCell,
    autoPause: typeof record.autoPause === "boolean" ? record.autoPause : defaultSettings.autoPause,
    replaySeconds: typeof record.replaySeconds === "number" ? record.replaySeconds : defaultSettings.replaySeconds,
    alwaysMultipleSelection: typeof record.alwaysMultipleSelection === "boolean"
      ? record.alwaysMultipleSelection
      : defaultSettings.alwaysMultipleSelection,
    showNotifications: typeof record.showNotifications === "boolean"
      ? record.showNotifications
      : defaultSettings.showNotifications,
    segmentRecording: normalizeSegmentRecording(record.segmentRecording),
  };
}

function normalizeSegmentRecording(raw: unknown): SegmentRecordingSettings {
  const fallback = defaultSettings.segmentRecording;
  if (!raw || typeof raw !== "object") return fallback;
  const record = raw as Record<string, unknown>;
  return {
    padBeforeSeconds: typeof record.padBeforeSeconds === "number" ? record.padBeforeSeconds : fallback.padBeforeSeconds,
    padAfterSeconds: typeof record.padAfterSeconds === "number" ? record.padAfterSeconds : fallback.padAfterSeconds,
    hardCapSeconds: typeof record.hardCapSeconds === "number" ? record.hardCapSeconds : fallback.hardCapSeconds,
    defaultSelection: record.defaultSelection === "full" ? "full" : "cue",
    noCueFallback: record.noCueFallback === "manual" ? "manual" : "hide",
    restorePosition: typeof record.restorePosition === "boolean" ? record.restorePosition : fallback.restorePosition,
    muteDuringTake: typeof record.muteDuringTake === "boolean" ? record.muteDuringTake : fallback.muteDuringTake,
  };
}

// 13px / 400px for both surfaces — exactly what the two surfaces rendered
// at before the controls existed (sizing-and-surface-fixes D1, S3).
export const defaultTooltipTheme: TooltipTheme = {
  tooltipTextSize: SURFACE_TEXT_SIZE.default,
  tooltipWidth: SURFACE_WIDTH.default,
  noteTextSize: SURFACE_TEXT_SIZE.default,
  noteWidth: SURFACE_WIDTH.default,
};