import { SettingsService } from "./services/settingsService.ts";
import {  MessageService } from "./services/messageService.ts";
import { DebugDataService } from "./services/debugDataService.ts";
import { CaptureCommandService } from "./services/captureCommandService.ts";
import { CaptureContextMenuService } from "./services/captureContextMenuService.ts";
import { CaptureOutboxBackgroundService } from "./services/captureOutboxBackgroundService.ts";
import { TabAudioRecorderService } from "./services/tabAudioRecorderService.ts";
import { QuickNoteCommandService } from "./services/quickNoteCommandService.ts";

const main = () => {
  try {
    const debugDataService = new DebugDataService();
    new MessageService(debugDataService);
    new SettingsService();
    new CaptureCommandService();
    new CaptureContextMenuService();
    new CaptureOutboxBackgroundService();
    new TabAudioRecorderService();
    new QuickNoteCommandService();
  } catch (error) {
    console.error(error);
  }
};

main();