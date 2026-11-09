import { SettingsService } from "./services/settingsService.ts";
import {  MessageService } from "./services/messageService.ts";
import { DebugDataService } from "./services/debugDataService.ts";
import { CaptureCommandService } from "./services/captureCommandService.ts";
import { CaptureOutboxBackgroundService } from "./services/captureOutboxBackgroundService.ts";

const main = () => {
  try {
    const debugDataService = new DebugDataService();
    new MessageService(debugDataService);
    new SettingsService();
    new CaptureCommandService();
    new CaptureOutboxBackgroundService();
  } catch (error) {
    console.error(error);
  }
};

main();