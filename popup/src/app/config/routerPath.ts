export enum AppRoutes {
  SETTINGS = "settings",
  CUSTOMIZE = "customize",
  DICTIONARY = "dictionary",
  QUICK_NOTE = "quickNote",
  ATTACH_AUDIO = "attachAudio",
  ABOUT = "about",
  DEBUG = "debug",
}

export const RouterPath: Record<AppRoutes, string> = {
  [AppRoutes.SETTINGS]: "/",
  [AppRoutes.CUSTOMIZE]: "/customize",
  [AppRoutes.DICTIONARY]: "/dictionary",
  [AppRoutes.QUICK_NOTE]: "/quick-note",
  [AppRoutes.ATTACH_AUDIO]: "/attach-audio",
  [AppRoutes.ABOUT]: "/about",
  [AppRoutes.DEBUG]: "/debug",
};
