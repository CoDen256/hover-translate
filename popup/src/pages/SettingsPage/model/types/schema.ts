import { Settings } from "@shared/types/settings.ts";

export type SettingsFormValues = Settings;

export interface Language {
  code: string;
  name: string;
}
