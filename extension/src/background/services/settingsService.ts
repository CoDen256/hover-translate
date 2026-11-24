import { SettingsMigrationsService } from "./settingsMigrationsService.ts";
import { StorageService } from "../../common/services/storageService.ts";
import { defaultSettings, defaultTooltipTheme } from "../../common/consts/defaultValues.ts";
import type { Settings, TooltipTheme } from "../../common/types/settings.ts";
import languageCatalog from "../../common/consts/languageCatalog.json";

export class SettingsService {
  static readonly SETTINGS_VERSION = 6;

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

  // A legacy stored theme (the eight-field YouTube-mirroring shape, D1) is
  // discarded rather than migrated — there is nothing in the new one-field
  // shape for it to migrate into. A theme already in the new shape is left
  // untouched.
  private async migrateTooltipTheme() {
    const currentTooltipTheme = await this.storageService.get<TooltipTheme | Record<string, unknown>>("tooltipTheme", "sync");
    if (!currentTooltipTheme || "useYouTubeSettings" in currentTooltipTheme || !("size" in currentTooltipTheme)) {
      await this.initializeDefaultTooltipTheme();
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
      : defaultSettings.targetLanguages;

    return { ...defaultSettings, targetLanguages };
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