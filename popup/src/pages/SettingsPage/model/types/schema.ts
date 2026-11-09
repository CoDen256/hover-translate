import { LeftClickAction, Settings } from "@shared/types/settings.ts";

export type SettingsFormValues = Settings;
export type { LeftClickAction };

export interface Language {
  code: string;
  name: string;
}
