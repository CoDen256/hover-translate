export enum AppRoutes {
  SETTINGS = "settings",
  CUSTOMIZE = "customize",
  DICTIONARY = "dictionary",
  QUICK_NOTE = "quickNote",
  ABOUT = "about",
  DEBUG = "debug",
}

export const RouterPath: Record<AppRoutes, string> = {
  [AppRoutes.SETTINGS]: "/",
  [AppRoutes.CUSTOMIZE]: "/customize",
  [AppRoutes.DICTIONARY]: "/dictionary",
  [AppRoutes.QUICK_NOTE]: "/quick-note",
  [AppRoutes.ABOUT]: "/about",
  [AppRoutes.DEBUG]: "/debug",
};
