import { SettingsService } from "./services/settingsService.ts";
import {  MessageService } from "./services/messageService.ts";
import { DebugDataService } from "./services/debugDataService.ts";
import { CaptureCommandService } from "./services/captureCommandService.ts";
import { CaptureContextMenuService } from "./services/captureContextMenuService.ts";
import { CaptureOutboxBackgroundService } from "./services/captureOutboxBackgroundService.ts";
import { TabAudioRecorderService } from "./services/tabAudioRecorderService.ts";
import { QuickNoteCommandService } from "./services/quickNoteCommandService.ts";
import { RecordingPillCommandService } from "./services/recordingPillCommandService.ts";
import { PillVisibilityRegistryService } from "./services/pillVisibilityRegistryService.ts";
import { ForvoAudioRequestWatcherService } from "./services/forvoAudioRequestWatcherService.ts";
import { ForvoAudioSendService } from "./services/forvoAudioSendService.ts";

function removeAllContextMenus(): Promise<void> {
  return new Promise((resolve) => chrome.contextMenus.removeAll(() => resolve()));
}

const main = async () => {
  try {
    // The service worker can restart and re-run this multiple times per
    // session — resetting the whole menu tree once, up front, before any
    // service creates its own item avoids both a duplicate-id error and a
    // race between services that each called removeAll() themselves.
    await removeAllContextMenus();

    const debugDataService = new DebugDataService();
    new MessageService(debugDataService);
    new SettingsService();
    new CaptureCommandService();
    new CaptureContextMenuService();
    new CaptureOutboxBackgroundService();
    new TabAudioRecorderService();
    new QuickNoteCommandService();
    new RecordingPillCommandService();
    new PillVisibilityRegistryService();
    new ForvoAudioRequestWatcherService();
    new ForvoAudioSendService();
  } catch (error) {
    console.error(error);
  }
};

main();
