import { TOOLTIP_WORD_CLASS, DATA_ATTRIBUTES } from "../consts/consts.ts";
import { TooltipService } from "../services/tooltipService.ts";
import { state } from "../state/stateManager.ts";
import { ISiteAdapter } from "../../common/adapters/ISiteAdapter.ts";

/**
 * Bidirectional formatting control characters. Invisible, but they travel
 * glued to the adjacent word and end up inside a word span's text.
 *
 * Jellyfin prefixes every single cue line with U+200E (LEFT-TO-RIGHT MARK) to
 * force LTR direction, so without stripping these the FIRST WORD OF EVERY LINE
 * reaches the translator as "\u200EHun" rather than "Hun" and comes back wrong
 * or empty. Cheap to strip everywhere, so we do it for all sites.
 */
const BIDI_CONTROL_CHARS = /[\u200E\u200F\u061C\u202A-\u202E\u2066-\u2069]/g;

export class SubtitleCore {
  constructor(
    private readonly tooltipService: TooltipService,
    private readonly siteAdapter: ISiteAdapter,
  ) {}

  public setWordsIndexes = () => {
    const allWords = document.querySelectorAll(`.${TOOLTIP_WORD_CLASS}`);
    allWords.forEach((word, index) => {
      if (word instanceof HTMLElement) {
        word.setAttribute(DATA_ATTRIBUTES.INDEX, String(index));
      }
    });
  };

  private createWordSpan(word: string): HTMLElement {
    const wordSpan = document.createElement("span");
    wordSpan.classList.add(TOOLTIP_WORD_CLASS);
    wordSpan.textContent = word + " ";
    if (!this.siteAdapter.usePointerDelegation) {
      wordSpan.addEventListener("pointerenter", this.tooltipService.handleWordMouseEnter);
      wordSpan.addEventListener("pointerleave", this.tooltipService.handleWordMouseLeave);
    }
    let isDrag = false;
    let startX = 0;
    let startY = 0;
    const DRAG_THRESHOLD = 5;

    wordSpan.addEventListener("pointerdown", (e: PointerEvent) => {
      isDrag = false;
      startX = e.clientX;
      startY = e.clientY;
    });

    wordSpan.addEventListener("pointermove", (e: PointerEvent) => {
      const diffX = Math.abs(e.clientX - startX);
      const diffY = Math.abs(e.clientY - startY);
      if (diffX > DRAG_THRESHOLD || diffY > DRAG_THRESHOLD) {
        isDrag = true;
      }
    });

    // Gated exactly like pointerenter/pointerleave above: on a delegated site
    // MutationObserverService's capture-phase document `click` already calls
    // handleWordClick, and two calls would run open() -> dismiss() -> open(),
    // aborting the first translation fan-out and remounting the surface.
    // Exactly one path fires per site type.
    if (!this.siteAdapter.usePointerDelegation) {
      wordSpan.addEventListener("pointerup", (e: PointerEvent) => {
        if (!isDrag) {
          // D5: one click path, owned by TooltipService — the inlined copy of
          // the old action switch that used to live here is gone.
          this.tooltipService.handleWordClick(e.shiftKey);
        }
      });
    }

    return wordSpan;
  }

  /**
   * Replaces each text node under `node` with word spans **in place**, leaving
   * every other node — comments especially — exactly where it is.
   *
   * It must work this way rather than rebuilding the segment's children,
   * because some sites render their captions with a framework that keeps live
   * references to nodes inside the segment. NRK TV is the case that forced
   * this: `tv-player-subtitles` is a Lit component, and Lit brackets its
   * child parts with `<!--?lit$…-->` marker comments *inside* the caption
   * span. Wiping the segment (the previous `textContent = ""`) deleted those
   * markers, so Lit's next render hit
   * `TypeError: Cannot read properties of null (reading 'insertBefore')` in
   * `_insert` and the subtitle component died permanently — captions froze on
   * the first cue and never recovered, with or without the extension's
   * tooltip. Moving existing nodes keeps their identity (appending a node
   * moves it, it does not clone), so a framework's references stay valid.
   *
   * Nested inline wrappers (`<i>`, `<b>`) are recursed into rather than
   * flattened, so their styling survives too — the previous version collected
   * everything into one flat fragment.
   */
  private splitTextNodesInPlace(node: Node): void {
    // A static copy: the live childNodes list mutates as we replace.
    [...node.childNodes].forEach((child) => {
      if (child.nodeType === Node.TEXT_NODE) {
        const words = (child.textContent ?? "")
          .replace(BIDI_CONTROL_CHARS, "")
          .split(/\s+/)
          .filter(Boolean);
        // Whitespace-only nodes are left alone — removing them would detach
        // framework-owned nodes for no gain.
        if (words.length === 0) return;
        const fragment = document.createDocumentFragment();
        words.forEach((word) => fragment.appendChild(this.createWordSpan(word)));
        (child as ChildNode).replaceWith(fragment);
      } else if (child instanceof HTMLElement) {
        // Already-split spans hold text; recursing into them would nest word
        // spans inside word spans and grow without bound on every re-split.
        if (child.classList.contains(TOOLTIP_WORD_CLASS)) return;
        if (child.tagName === "BR") return;
        this.splitTextNodesInPlace(child);
      }
      // Comments (framework markers) and anything else: untouched.
    });
  }

  public splitCaptionIntoSpans(captionSegment: HTMLElement) {
    this.splitTextNodesInPlace(captionSegment);
  }

  public updateCaptionWindowSize(): void {
    const segments = document.querySelectorAll(this.siteAdapter.captionSegmentSelector);
    let maxWidth = 0;

    segments.forEach((segment) => {
      if (segment instanceof HTMLElement) {
        const rect = segment.getBoundingClientRect();
        maxWidth = Math.max(maxWidth, rect.width);
      }
    });

    const captionWindow = document.querySelector(this.siteAdapter.captionWindowSelector);
    if (captionWindow instanceof HTMLElement) {
      captionWindow.style.width = `${maxWidth}px`;
    }
  }

  public handlePointerLeaveOnCaptionWindow = ((event: Event) => {
    const pointerEvent = event as PointerEvent;
    if (state.settings.alwaysMultipleSelection && !pointerEvent.shiftKey) {
      this.tooltipService.clearSelectedWords();
    }
  }) as EventListener;

  // Word-span listeners are owned by the DOM nodes MutationObserverService
  // tears down (handleRemovedNode) or that get replaced on the next caption
  // update — nothing is held at the instance level to release here.
  public dispose(): void {
    return;
  }
}