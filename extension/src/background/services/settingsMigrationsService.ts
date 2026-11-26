import { Settings } from "../../common/types/settings.ts";

type SettingsMigration = (oldSettings: Settings) => Settings;

export class SettingsMigrationsService {
  private readonly settingsMigrations: Record<number, SettingsMigration> = {
    2: (oldSettings) => ({
      ...oldSettings,
    }),
    3: (oldSettings) => ({
      ...oldSettings,
      useDictionary: true,
      alwaysMultipleSelection: false,
      showNotifications: true,
    }),
    4: (oldSettings) => {
      // NOTE: useDictionary is dropped here. It once became `leftClickAction`,
      // which no longer exists either (sizing-and-surface-fixes D5): a plain
      // click captures and Shift+click saves to the dictionary, with no
      // setting in between, so there is nothing left to migrate it onto.
      return {
        ...oldSettings,
        useDictionary: undefined,
      };
    },
    5: (oldSettings) => {
      // NOTE: translator/targetLanguageCode/targetLanguageCodes — replaced by
      // providers[]/targetLanguages[] (smia-translation-and-stabbur-capture).
      const legacy = oldSettings as unknown as {
        translator?: string;
        targetLanguageCode?: string;
        targetLanguageCodes?: string[];
      };

      const providers = legacy.translator ? [legacy.translator] : ["google"];

      const targetLanguages = legacy.targetLanguageCode
        ? [legacy.targetLanguageCode, ...(legacy.targetLanguageCodes ?? []).filter((l) => l !== legacy.targetLanguageCode)]
        : ["en"];

      const sourceLanguageCode = oldSettings.sourceLanguageCode === "auto" ? "nb" : oldSettings.sourceLanguageCode;

      return {
        ...oldSettings,
        sourceLanguageCode,
        providers,
        targetLanguages,
      };
    },
    6: (oldSettings) => ({
      ...oldSettings,
      maxCandidatesPerCell: 0,
    }),
  };

  /*
    * Migrate settings from one version to another.
   */
  public migrate(
    oldSettings: Settings | null,
    currentVersion: number,
    targetVersion: number
  ): Settings | null {

    if (!oldSettings) {
      return null;
    }

    let versionToMigrate = currentVersion;
    let newSettings = oldSettings;

    while (versionToMigrate < targetVersion) {
      const migration = this.settingsMigrations[versionToMigrate + 1];
      if (migration) {
        newSettings = migration(newSettings);
      }
      versionToMigrate++;
    }

    return newSettings;
  }
}