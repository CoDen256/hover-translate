import { SettingsService } from "./services/settingsService.ts";
import {  MessageService } from "./services/messageService.ts";
import { DebugDataService } from "./services/debugDataService.ts";

const main = () => {
  try {
    const debugDataService = new DebugDataService();
    new MessageService(debugDataService);
    new SettingsService();
  } catch (error) {
    console.error(error);
  }
};

main();