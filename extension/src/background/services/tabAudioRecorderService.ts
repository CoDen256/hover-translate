import { OutboxService } from "../../common/services/outboxService.ts";

const OFFSCREEN_URL = "extension/dist/offscreen.html";

interface KeepRecordingResult {
  sha256?: string;
  durationMs?: number;
  error?: string;
}

function getMediaStreamIdAsync(options: chrome.tabCapture.GetMediaStreamOptions): Promise<string> {
  return new Promise((resolve, reject) => {
    chrome.tabCapture.getMediaStreamId(options, (streamId) => {
      if (chrome.runtime.lastError || !streamId) {
        reject(new Error(chrome.runtime.lastError?.message ?? "Failed to get tab capture stream id."));
        return;
      }
      resolve(streamId);
    });
  });
}

// Owns the offscreen-document lifecycle and the two tab-audio commands
// (task 13). A service worker cannot reliably hold a MediaRecorder across
// its own suspend/wake cycle, so the actual recording lives in the
// offscreen document (offscreen.ts) — this class only relays commands to
// it and turns a successful "keep" into a capture outbox entry.
export class TabAudioRecorderService {
  private recordingTabId: number | null = null;

  constructor(
    private readonly outboxService: OutboxService = new OutboxService(),
  ) {
    chrome.commands.onCommand.addListener(this.handleCommand);
  }

  private handleCommand = (command: string): void => {
    if (command === "toggle-tab-recording") {
      this.toggleRecording().catch((error) => console.error("[HoverTranslate] toggle recording failed:", error));
    } else if (command === "keep-tab-audio") {
      this.keepAudio().catch((error) => console.error("[HoverTranslate] keep audio failed:", error));
    }
  };

  private async ensureOffscreenDocument(): Promise<void> {
    const hasDocument = await chrome.offscreen.hasDocument();
    if (hasDocument) return;

    await chrome.offscreen.createDocument({
      url: OFFSCREEN_URL,
      reasons: [chrome.offscreen.Reason.USER_MEDIA],
      justification: "Recording tab audio for a stabbur capture",
    });
  }

  private async getActiveTab(): Promise<chrome.tabs.Tab | undefined> {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    return tab;
  }

  private async toggleRecording(): Promise<void> {
    const tab = await this.getActiveTab();
    if (!tab?.id) return;

    if (this.recordingTabId === tab.id) {
      await chrome.runtime.sendMessage({ target: "offscreen", action: "stopTabRecording" });
      this.recordingTabId = null;
      return;
    }

    await this.ensureOffscreenDocument();
    const streamId = await getMediaStreamIdAsync({ targetTabId: tab.id });
    await chrome.runtime.sendMessage({ target: "offscreen", action: "startTabRecording", streamId });
    this.recordingTabId = tab.id;
  }

  private async keepAudio(): Promise<void> {
    if (this.recordingTabId === null) return;

    const tab = await this.getActiveTab();
    if (!tab || tab.id !== this.recordingTabId) return;

    const result = await chrome.runtime.sendMessage({ target: "offscreen", action: "keepTabRecording" }) as KeepRecordingResult;
    if (!result?.sha256 || result.durationMs === undefined) {
      console.error("[HoverTranslate] keep audio failed:", result?.error);
      return;
    }

    const videoId = this.extractYoutubeVideoId(tab.url);

    await this.outboxService.enqueue({
      id: crypto.randomUUID(),
      // No text was selected for an audio-only capture — stabbur requires
      // a non-empty selected_text (REQUIRED_CAPTURE_FIELDS), so this is a
      // deliberate placeholder, not a stand-in for real text.
      selected_text: "(audio capture)",
      source: {
        web: tab.url,
        title: tab.title,
        ...(videoId ? { youtube: videoId } : {}),
      },
      audio_blob: result.sha256,
      // The whole uploaded clip is the selection (D11 — the wide clip is
      // never trimmed): marking a narrower interesting span within it
      // would need the operator to pick one, which isn't built here.
      audio_sel_ms: [0, result.durationMs],
    });
    await this.outboxService.flushAll();
  }

  private extractYoutubeVideoId(url?: string): string | null {
    if (!url) return null;
    try {
      return new URL(url).searchParams.get("v");
    } catch {
      return null;
    }
  }
}
