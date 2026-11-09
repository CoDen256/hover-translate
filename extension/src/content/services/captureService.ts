import { ISiteAdapter } from "../../common/adapters/ISiteAdapter.ts";
import { VideoController } from "../core/videoController.ts";
import { CaptureSource } from "../../common/types/stabbur.ts";
import { state } from "../state/stateManager.ts";
import { toStabburSourceLang } from "../../common/consts/languageMapping.ts";

// How much surrounding text counts as "context" for a selection capture:
// the selection's closest block-level ancestor's full text, capped at 500
// characters so an accidental whole-page selection doesn't balloon the
// capture (task 11.2).
const CONTEXT_MAX_CHARS = 500;

export class CaptureService {
  constructor(
    private readonly siteAdapter: ISiteAdapter | null,
    private readonly videoController: VideoController,
  ) {
    chrome.runtime.onMessage.addListener(this.handleMessage);
  }

  public dispose(): void {
    chrome.runtime.onMessage.removeListener(this.handleMessage);
  }

  private handleMessage = (message: { action?: string }): void => {
    if (message?.action === "captureSelection") {
      this.captureCurrentSelection();
    }
  };

  private getContextText(range: Range): string {
    const container = range.commonAncestorContainer;
    const element = container instanceof Element ? container : container.parentElement;
    const blockAncestor = element?.closest("p, div, section, article, li, blockquote") ?? element;
    const text = (blockAncestor?.textContent ?? "").trim();
    return text.length > CONTEXT_MAX_CHARS ? `${text.slice(0, CONTEXT_MAX_CHARS)}…` : text;
  }

  private buildSource(): CaptureSource {
    const source: CaptureSource = {
      web: window.location.href,
      title: document.title,
    };

    // YouTube-only provenance: a timecode asserts WHEN the selection was
    // made, never that audio was captured (task 11.4 — no audio, no
    // audio-related request is issued here at all).
    const videoId = this.siteAdapter?.getVideoId?.();
    if (videoId) {
      const currentTimeMs = this.videoController.currentTimeMs;
      source.youtube = videoId;
      source.cueStartMs = currentTimeMs ?? undefined;
      source.cueEndMs = currentTimeMs ?? undefined;
    }

    return source;
  }

  public async captureCurrentSelection(): Promise<void> {
    const selection = window.getSelection();
    const selectedText = selection?.toString().trim();
    if (!selection || !selectedText || selection.rangeCount === 0) return;

    const range = selection.getRangeAt(0);
    const contextText = this.getContextText(range);
    const source = this.buildSource();

    // Enqueued in the background (task 12's outbox), not sent directly from
    // here — delivery then no longer depends on this tab/content-script
    // instance staying alive, and a failed send is retried rather than lost.
    chrome.runtime.sendMessage({
      action: "enqueueCapture",
      data: {
        // Generated at capture time, not send time (task 11.5) — reused on
        // every outbox retry (D9) so a lost-response retry never mints a
        // duplicate note.
        id: crypto.randomUUID(),
        selected_text: selectedText,
        source,
        source_lang: toStabburSourceLang(state.settings.sourceLanguageCode),
        context_text: contextText || undefined,
      },
    }).catch((error) => console.error("[HoverTranslate] Capture enqueue failed:", error));
  }
}
