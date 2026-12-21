import { ISiteAdapter } from "../../common/adapters/ISiteAdapter.ts";
import { VideoController } from "../core/videoController.ts";
import { CaptureSource } from "../../common/types/stabbur.ts";
import { state } from "../state/stateManager.ts";
import { toStabburSourceLang } from "../../common/consts/languageMapping.ts";
import { InlineCaptureSurfaceService, CapturePrefill } from "./inlineCaptureSurfaceService.ts";
import { CueTrackerService } from "./cueTrackerService.ts";

// How much surrounding text counts as "context" for a selection capture:
// the selection's closest block-level ancestor's full text, capped at 500
// characters so an accidental whole-page selection doesn't balloon the
// capture (task 11.2).
const CONTEXT_MAX_CHARS = 500;

function formatCueTimecode(ms: number): string {
  const totalSeconds = Math.floor(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

export class CaptureService {
  private readonly surface = new InlineCaptureSurfaceService();

  constructor(
    private readonly siteAdapter: ISiteAdapter | null,
    private readonly videoController: VideoController,
    // segment-recording: null on a page with no cue timing to seed from
    // (no matching site adapter) — the surface then offers no segment
    // recording at all, per the spec's "no cue is known" default.
    private readonly cueTrackerService: CueTrackerService | null = null,
  ) {
    chrome.runtime.onMessage.addListener(this.handleMessage);
  }

  public dispose(): void {
    chrome.runtime.onMessage.removeListener(this.handleMessage);
    this.surface.dispose();
  }

  private handleMessage = (message: { action?: string }): void => {
    if (message?.action === "captureSelection") {
      this.openCaptureSurface();
    }
  };

  private contextFromElement(element: Element | null): string {
    const blockAncestor = element?.closest("p, div, section, article, li, blockquote") ?? element;
    const text = (blockAncestor?.textContent ?? "").trim();
    return text.length > CONTEXT_MAX_CHARS ? `${text.slice(0, CONTEXT_MAX_CHARS)}…` : text;
  }

  private getContextText(range: Range): string {
    const container = range.commonAncestorContainer;
    return this.contextFromElement(container instanceof Element ? container : container.parentElement);
  }

  private buildSource(activeSpan: ReturnType<CueTrackerService["getActiveSpan"]>): CaptureSource {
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
      // segment-recording 1.1: a real cue SPAN where the tracker has one,
      // not the single point-in-time `currentTimeMs` used to stand in for
      // both ends before this change.
      source.cueStartMs = activeSpan?.startMs ?? currentTimeMs ?? undefined;
      source.cueEndMs = activeSpan?.endMs ?? currentTimeMs ?? undefined;
    }

    return source;
  }

  /** segment-recording: the seed the panel renders from, or null where no
   *  cue timing is known at all (task 1.1/1.2).
   *
   *  `activeSpan` MUST be the same value `buildSource()` used for
   *  `source.cueStartMs`/`cueEndMs` — not a second, later call to
   *  `getActiveSpan()`. The caption DOM can change between two calls (the
   *  tracker samples on every mutation), so a second call could resolve to
   *  a different cue than the one just seeded into `source`, and
   *  `getNeighbours()` would then return the neighbours of the WRONG cue —
   *  this was the root cause of `add next` jumping to an unrelated cue
   *  (T-08) and the strip never showing a neighbour block (T-09). */
  private buildSegmentSeed(
    source: CaptureSource,
    activeSpan: ReturnType<CueTrackerService["getActiveSpan"]>,
  ): CapturePrefill["segmentSeed"] {
    if (source.cueStartMs == null || source.cueEndMs == null) return null;
    const neighbours = (activeSpan && this.cueTrackerService)
      ? this.cueTrackerService.getNeighbours(activeSpan.startMs)
      : { prev: null, next: null };
    return {
      cueStartMs: source.cueStartMs,
      cueEndMs: source.cueEndMs,
      exact: activeSpan?.exact ?? true,
      prev: neighbours.prev,
      next: neighbours.next,
    };
  }

  // D5: the shortcut and context menu both open a review surface now —
  // nothing is sent until the operator confirms. Works with no selection
  // too (C13), prefilling only the source.
  public openCaptureSurface(): void {
    const selection = window.getSelection();
    const selectedText = selection?.toString().trim() ?? "";
    const hasSelection = !!selectedText && !!selection && selection.rangeCount > 0;

    let contextText = "";
    let anchorRect: CapturePrefill["anchorRect"] = null;
    if (hasSelection) {
      const range = selection.getRangeAt(0);
      contextText = this.getContextText(range);
      const rect = range.getBoundingClientRect();
      anchorRect = { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom };
    }

    this.openSurface(selectedText, contextText, anchorRect);
  }

  /**
   * D5: the click-to-capture entry point. A clicked word reaches the SAME
   * surface, prefilled the same way and with the same provenance, as
   * selecting that word and invoking capture — `buildSource()` and the cue
   * label below are shared, never reimplemented (K3).
   */
  public openCaptureForText(request: {
    text: string;
    anchorElement: HTMLElement | null;
    anchorRect: CapturePrefill["anchorRect"];
  }): void {
    const text = request.text.trim();
    if (!text) return;
    this.openSurface(text, this.contextFromElement(request.anchorElement), request.anchorRect);
  }

  private openSurface(
    selectedText: string,
    contextText: string,
    anchorRect: CapturePrefill["anchorRect"],
  ): void {
    const activeSpan = this.cueTrackerService?.getActiveSpan() ?? null;
    const source = this.buildSource(activeSpan);
    const cueTimecodeLabel = source.cueStartMs != null ? formatCueTimecode(source.cueStartMs) : null;
    const segmentSeed = this.buildSegmentSeed(source, activeSpan);

    this.surface.open(
      {
        text: selectedText,
        context: contextText,
        source,
        anchorRect,
        cueTimecodeLabel,
        segmentSeed,
        videoController: segmentSeed ? this.videoController : null,
      },
      ({ selectedText: confirmedText, contextText: confirmedContext, source: confirmedSource, type, audio }) => {
        // Enqueued in the background (task 12's outbox), not sent directly
        // from here — delivery then no longer depends on this tab/content-
        // script instance staying alive, and a failed send is retried
        // rather than lost.
        chrome.runtime.sendMessage({
          action: "enqueueCapture",
          data: {
            // Generated at capture time, not send time (task 11.5) — reused
            // on every outbox retry (D9) so a lost-response retry never
            // mints a duplicate note.
            id: crypto.randomUUID(),
            selected_text: confirmedText,
            // segment-recording 4.2: `confirmedSource` is the ORIGINAL,
            // un-adjusted cue — buildSegmentSeed()'s cueStartMs/cueEndMs are
            // never rewritten by the panel's trim, so provenance always
            // survives an adjusted or widened span.
            source: confirmedSource,
            type,
            source_lang: toStabburSourceLang(state.settings.sourceLanguageCode),
            context_text: confirmedContext || undefined,
            // D4: translations are reference-only in the surface, never sent.
            ...(audio
              ? { pending_audio_outbox_id: audio.outboxId, audio_sel_ms: [audio.selStartMs, audio.selEndMs] }
              : {}),
          },
        }).catch((error) => console.error("[HoverTranslate] Capture enqueue failed:", error));
      },
    );
  }
}
