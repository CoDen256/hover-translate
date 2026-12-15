import { SettingsMigrationsService } from "./settingsMigrationsService.ts";
import { StorageService } from "../../common/services/storageService.ts";
import { defaultSettings, defaultTooltipTheme } from "../../common/consts/defaultValues.ts";
import type { Settings } from "../../common/types/settings.ts";
import { isCurrentTooltipThemeShape, normalizeTooltipTheme } from "../../common/ui/surfaceSizing.ts";
import languageCatalog from "../../common/consts/languageCatalog.json";

export class SettingsService {
  static readonly SETTINGS_VERSION = 7;

  constructor(
    private readonly storageService: StorageService = new StorageService(),
    private readonly settingsMigrationsService: SettingsMigrationsService = new SettingsMigrationsService(),
  ) {
    this.setUpChromeEventListeners();
  }
  private setUpChromeEventListeners() {
    chrome.runtime.onInstalled.addListener((details) => {
      if (details.reason === "install") {
        this.handleExtensionInstall();
      } else if (details.reason === "update") {
        this.handleExtensionUpdate();
      }
    });
  }
  
  private async handleExtensionInstall() {
    const isAlreadyInstalled = await this.storageService.get("installedAt", "sync");
    if (isAlreadyInstalled) return;

    this.initializeDefaultSettings();
    this.initializeDefaultTooltipTheme();

    const currentTime = Date.now();
    this.storageService.set("installedAt", currentTime, "sync");
    this.storageService.set("updatedAt", currentTime, "sync");

    chrome.action.openPopup();
  }
  
  private async handleExtensionUpdate() {
    this.migrateSettings();
    this.migrateTooltipTheme();
    this.removeStaleAnkiData();

    this.storageService.set("updatedAt", Date.now(), "sync");
  }

  private async removeStaleAnkiData() {
    await this.storageService.remove("ankiSettings", "sync");
    await this.storageService.remove("ankiCredentials", "local");
    await this.storageService.remove("ankiHistory", "local");
  }

  private async migrateSettings() {
    const currentVersion = (await this.storageService.get<number>("settingsVersion", "sync")) || 0;
    const currentSettings = await this.storageService.get<Settings>("settings", "sync");

    const migrated = this.settingsMigrationsService.migrate(
      currentSettings, 
      currentVersion, 
      SettingsService.SETTINGS_VERSION
    );
    
    if (!migrated) {
      await this.initializeDefaultSettings();
      return;
    }
    
    this.storageService.set("settings", migrated, "sync");
    this.storageService.set("settingsVersion", SettingsService.SETTINGS_VERSION, "sync");
  }

  // T4: a stored `{size: "small"|"medium"|"large"}` is MAPPED onto the px
  // size that step actually rendered at (11/13/16) rather than discarded —
  // an operator who chose Large keeps a large tooltip. The eight-field
  // YouTube-mirroring shape still resolves to the defaults, since it carries
  // no size these four controls can use. Normalising also clamps any
  // out-of-range number a hand-edited or future value might hold.
  private async migrateTooltipTheme() {
    const stored = await this.storageService.get<unknown>("tooltipTheme", "sync");
    const normalized = normalizeTooltipTheme(stored);
    if (!stored || !isCurrentTooltipThemeShape(stored)) {
      this.storageService.set("tooltipTheme", normalized, "sync");
    }
  }

  private getUserLanguage(): string {
    return chrome.i18n.getUILanguage();
  }

  private async getInitialSettings(): Promise<Settings> {
    const userLanguage = this.getUserLanguage();
    const availableTargetLanguages = languageCatalog.targetLanguages.map((lang) => lang.code);

    const targetLanguages = availableTargetLanguages.includes(userLanguage)
      ? [userLanguage]
      : defaultSettings.machineTranslation.targetLanguages;

    return {
      ...defaultSettings,
      machineTranslation: { ...defaultSettings.machineTranslation, targetLanguages },
    };
  }

  private async initializeDefaultSettings() {
    const initialSettings = await this.getInitialSettings();
    this.storageService.set("settings", initialSettings, "sync");
    this.storageService.set("settingsVersion", SettingsService.SETTINGS_VERSION, "sync");
  }

  private async initializeDefaultTooltipTheme() {
    this.storageService.set("tooltipTheme", defaultTooltipTheme, "sync");
  }
}