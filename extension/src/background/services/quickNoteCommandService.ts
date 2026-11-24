// Alt+N is bound to Chrome's built-in `_execute_action` command, which opens
// the popup directly — there is no way to parameterise which URL it opens.
// This listener (which still fires alongside the built-in behaviour) leaves
// a short-lived flag for the popup to read on mount and route itself to
// Quick Note (design task 3.7).
export class QuickNoteCommandService {
  constructor() {
    chrome.commands.onCommand.addListener(this.handleCommand);
  }

  private handleCommand = (command: string) => {
    if (command !== "_execute_action") return;
    chrome.storage.session.set({ openQuickNote: true });
  };
}
