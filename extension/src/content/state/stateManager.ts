import { Settings, TooltipTheme } from "../../common/types/settings.ts";
import { defaultSettings, defaultTooltipTheme, normalizeSettings } from "../../common/consts/defaultValues.ts";
import { StorageService } from "../../common/services/storageService.ts";
import { normalizeTooltipTheme } from "../../common/ui/surfaceSizing.ts";

class StateManager {
  public settings: Settings;
  public tooltipTheme: TooltipTheme;
  public cacheLoaded: boolean;
  
  constructor(
    private readonly storageService: StorageService = new StorageService(),
  ) {
    this.settings = defaultSettings;
    this.tooltipTheme = defaultTooltipTheme;
    this.cacheLoaded = false;

    this.initializeSettings();
    this.checkStorageChanges();
  }

  initializeSettings() {
    this.storageService.get<unknown>("settings", "sync")
      .then((settings) => this.settings = normalizeSettings(settings));
    // Any stored shape — four fields, a named step, the eight-field legacy
    // theme — resolves to four in-range numbers, so a surface never reads a
    // value it cannot render (sizing-and-surface-fixes S16).
    this.storageService.get<unknown>("tooltipTheme", "sync")
      .then((tooltipTheme) => this.tooltipTheme = normalizeTooltipTheme(tooltipTheme));
  }

  checkStorageChanges() {
    chrome.storage.onChanged.addListener((changes, namespace) => {
      if (namespace === "sync") {
        if (changes.settings) {
          this.settings = normalizeSettings(changes.settings.newValue);
        }
        if (changes.tooltipTheme) {
          this.tooltipTheme = normalizeTooltipTheme(changes.tooltipTheme.newValue);
        }
      }
    });
  }
}

export const state = new StateManager();