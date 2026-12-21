import { describe, expect, it } from "vitest";
import { defaultSettings, normalizeSettings } from "./defaultValues.ts";

describe("normalizeSettings", () => {
  it("resolves null to defaults", () => {
    expect(normalizeSettings(null)).toEqual(defaultSettings);
  });

  it("resolves undefined to defaults", () => {
    expect(normalizeSettings(undefined)).toEqual(defaultSettings);
  });

  it("resolves {} to defaults", () => {
    expect(normalizeSettings({})).toEqual(defaultSettings);
  });

  it("resolves the pre-v7 shape (top-level providers/targetLanguages)", () => {
    const stale = {
      sourceLanguageCode: "nb",
      providers: ["google"],
      targetLanguages: ["en"],
    };
    const result = normalizeSettings(stale);
    expect(result.sourceLanguageCode).toBe("nb");
    expect(result.machineTranslation).toEqual({
      enabled: true,
      providers: ["google"],
      targetLanguages: ["en"],
    });
    expect(result.dictionary).toEqual(defaultSettings.dictionary);
  });

  it("fills in a partial machineTranslation block with defaults", () => {
    const partial = { machineTranslation: { enabled: true } };
    const result = normalizeSettings(partial);
    expect(result.machineTranslation).toEqual({
      enabled: true,
      providers: defaultSettings.machineTranslation.providers,
      targetLanguages: defaultSettings.machineTranslation.targetLanguages,
    });
    expect(result.dictionary).toEqual(defaultSettings.dictionary);
  });

  it("passes a current, valid object through unchanged (identity)", () => {
    const current = {
      sourceLanguageCode: "nb",
      machineTranslation: { enabled: true, providers: ["deepl"], targetLanguages: ["de", "en"] },
      dictionary: { enabled: true, providers: ["dictcc"], targetLanguages: ["en"] },
      maxCandidatesPerCell: 3,
      autoPause: false,
      replaySeconds: 5,
      alwaysMultipleSelection: true,
      showNotifications: false,
    };
    expect(normalizeSettings(current)).toEqual(current);
  });
});
