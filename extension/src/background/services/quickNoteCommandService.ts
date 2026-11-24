// Alt+N is a regular command (`open-quick-note`), not Chrome's reserved
// `_execute_action` — that reserved command opens the popup internally
// without ever dispatching to chrome.commands.onCommand listeners, which
// made an earlier version of this service dead code (it never fired). A
// plain command does fire onCommand, so this both opens the popup itself
// (chrome.action.openPopup(), Chrome 127+) and leaves a short-lived flag
// for the popup to read on mount and route itself to Quick Note (design
// task 3.7).
export class QuickNoteCommandService {
  constructor() {
    chrome.commands.onCommand.addListener(this.handleCommand);
  }

  private handleCommand = async (command: string): Promise<void> => {
    if (command !== "open-quick-note") return;
    await chrome.storage.session.set({ openQuickNote: true });
    chrome.action.openPopup().catch(() => {
      /* no window currently has focus to attach a popup to — ignore */
    });
  };
}
