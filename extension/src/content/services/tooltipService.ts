import {
  TOOLTIP_CLASS,
  TOOLTIP_WORD_CLASS,
  DATA_ATTRIBUTES,
  TOOLTIP_SELECTED_WORD_CLASS,
  NOTIFICATION_TOOLTIP_CLASS,
} from "../consts/consts.ts";
import { isCaptionWindowInUpperHalf } from "../utils/domUtils.ts";
import { TranslationCellResult, TranslationCore } from "../core/translationCore";
import { StorageService } from "../../common/services/storageService.ts";
import { state } from "../state/stateManager.ts";
import { TranslationData } from "../../common/types/translations.ts";
import { ISiteAdapter } from "../../common/adapters/ISiteAdapter.ts";
import {
  createTranslationsBlock,
  TranslationsBlockCellState,
  TranslationsBlockFallbackHandle,
  TranslationsBlockHandle,
  TranslationsBlockKind,
  TranslationsBlockRow,
} from "../../common/ui/translationsBlock/buildTranslationsBlock.ts";
import { applyTooltipSizing } from "../../common/ui/surfaceSizing.ts";

interface AbortableElement extends HTMLElement {
  abortController?: AbortController;
}

/**
 * The slice of `CaptureService` the tooltip needs. Declared structurally so
 * `TooltipService` does not import the capture graph and the two modules
 * stay free of a cycle.
 */
export interface ICaptureSurfaceOpener {
  openCaptureForText(request: {
    text: string;
    anchorElement: HTMLElement | null;
    anchorRect: { left: number; right: number; top: number; bottom: number } | null;
  }): void;
}

interface FallbackCollapseState {
  collapsed: boolean;
  fallback: TranslationsBlockFallbackHandle | null;
}

export class TooltipService {
  private selectedWordsNodes: Set<HTMLElement>;
  private firstSelectedWordNode: HTMLElement | null;
  private lastSelectedWordNode: HTMLElement | null;

  constructor(
    private readonly translationCore: TranslationCore,
    private readonly siteAdapter: ISiteAdapter,
    // D5: the click-to-capture path. A graph-level reference rather than a
    // message round-trip — both services already live in the same content
    // graph (content.ts), and the surface must open on the click's own task
    // so the prefill and the anchor rect are read while the word is still
    // under the cursor.
    private readonly captureService: ICaptureSurfaceOpener | null = null,
    private readonly storageService: StorageService = new StorageService(),
  )
  {
    this.selectedWordsNodes = new Set<HTMLElement>();
    this.firstSelectedWordNode = null;
    this.lastSelectedWordNode = null;
  }

  public deleteActiveTooltip() {
    document
      .querySelectorAll(`.${TOOLTIP_CLASS}`)
      .forEach((tooltip) => tooltip.remove());
  }

  public dispose(): void {
    document.querySelectorAll(`.${TOOLTIP_WORD_CLASS}`).forEach((word) => {
      const abortController = (word as AbortableElement).abortController;
      abortController?.abort();
    });
    this.deleteActiveTooltip();
    this.clearSelectedWords();
  }

  private async showTooltip(targetNode: AbortableElement) {
    // Capture synchronously — a subtitle update racing the async translation
    // can call clearSelectedWords(), nulling firstSelectedWordNode mid-flight.
    const anchorNode = this.firstSelectedWordNode;
    if (!anchorNode) return;

    // One assembly, shared with the click path (hoveredText) so the string
    // that gets translated is always the string the capture surface prefills.
    const textToTranslate = this.hoveredText();
    if (!textToTranslate) return;

    const subtitlesContainer = document.querySelector<HTMLElement>(this.siteAdapter.captionWindowSelector);
    if (!subtitlesContainer) return;

    // Create a new AbortController for this element — shared by every cell
    // this hover fans out to, so a pointer-leave aborts all of them at once.
    const abortController = new AbortController();
    targetNode.abortController = abortController;

    // SA2/SA10-SA13: each kind is requested only when enabled and only for
    // its own target languages — never the other's, never a cross-product.
    const mt = state.settings.machineTranslation;
    const dict = state.settings.dictionary;
    const rows: TranslationsBlockRow[] = [
      ...(mt.enabled ? [{ kind: "machineTranslation" as const, providers: mt.providers, languages: mt.targetLanguages }] : []),
      ...(dict.enabled ? [{ kind: "dictionary" as const, providers: dict.providers, languages: dict.targetLanguages }] : []),
    ].flatMap(({ kind, providers, languages }) =>
      (providers.length ? providers : kind === "machineTranslation" ? ["google"] : []).map((provider) => ({
        kind, provider, languages: languages.length ? languages : ["en"],
      }))
    );

    // SA-12: both kinds disabled (or neither has a provider selected) — say
    // so rather than rendering an empty surface that reads as a failure.
    if (rows.length === 0) {
      this.showNothingConfiguredTooltip(targetNode);
      return;
    }

    const bandLanguages = Array.from(new Set(rows.flatMap((row) => row.languages)));

    this.deleteActiveTooltip();

    // Use document.body.contains instead of subtitlesContainer.contains — on sites
    // like Netflix the subtitle DOM may be rebuilt during the async translation,
    // orphaning targetNode from the container even though the hover is still valid.
    if (!document.body.contains(anchorNode)) return;

    const tooltip = document.createElement("div");
    tooltip.className = TOOLTIP_CLASS;
    tooltip.style.visibility = "hidden";

    // D2/D3: the band-and-chip layout, the same markup and CSS the inline
    // note surfaces reuse, sized from the operator's own tooltip scale — no
    // page/caption inheritance anywhere in this block. The hovered text is
    // not repeated inside it (sizing-and-surface-fixes D4).
    const block = createTranslationsBlock({
      languages: bandLanguages,
      rows,
    });
    this.applyTooltipSizing(block.root, textToTranslate.trim().includes(" "));
    tooltip.appendChild(block.root);

    const container = document.fullscreenElement ? document.fullscreenElement : document.body;
    container.appendChild(tooltip);

    this.positionTooltip(anchorNode, tooltip, subtitlesContainer);

    // Smia-down state for this one hover only — a fresh object per
    // showTooltip() call, so the next hover always retries smia fresh
    // rather than remembering "down" forever within the session.
    const fallbackState: FallbackCollapseState = { collapsed: false, fallback: null };

    // D3: each cell resolves and paints independently — never Promise.all
    // the set. Bookkeeping-only Promise.allSettled below does not gate
    // rendering; it only clears the shared abortController once nothing is
    // left in flight and repositions once for the final, settled height.
    const cellPromises = rows.flatMap(({ kind, provider, languages }) =>
      languages.map((targetLanguageCode) =>
        this.resolveMatrixCell(
          textToTranslate, kind, provider, targetLanguageCode, abortController.signal,
          block, fallbackState,
        )
      )
    );

    Promise.allSettled(cellPromises).then(() => {
      delete targetNode.abortController;
      if (document.body.contains(tooltip) && document.body.contains(anchorNode)) {
        this.positionTooltip(anchorNode, tooltip, subtitlesContainer);
      }
    });
  }

  // The configured tooltip text size and width, as the three custom
  // properties the shared block reads (sizing-and-surface-fixes D2/T1). Every
  // derived size stays absolute px, so the player's caption settings still
  // cannot reach the tooltip at any configured size (S12).
  private applyTooltipSizing(root: HTMLElement, wide: boolean): void {
    applyTooltipSizing(root, state.tooltipTheme, { wide });
  }

  private async resolveMatrixCell(
    text: string,
    kind: TranslationsBlockKind,
    provider: string,
    targetLanguageCode: string,
    signal: AbortSignal,
    block: TranslationsBlockHandle,
    fallbackState: FallbackCollapseState,
  ): Promise<void> {
    try {
      // The dictionary kind has no local fallback translator (SA2) — only a
      // machine-translation cell can ever report isFallback below.
      const result = kind === "dictionary"
        ? await this.translationCore.translateDictionaryCell(text, provider, targetLanguageCode, signal)
        : await this.translationCore.translateCell(text, provider, targetLanguageCode, signal);
      if (signal.aborted) return;

      // Every configured provider calls the same unreachable smia host, so
      // once one cell reports a transport-failure fallback the rest are
      // about to show the identical Google answer — one row for that, not
      // N duplicate "fallback: google" rows (one per provider).
      if (result.isFallback) {
        this.renderFallbackCollapse(result, targetLanguageCode, block, fallbackState);
        return;
      }

      block.setCell(kind, provider, targetLanguageCode, this.toCellState(result));
    } catch (error) {
      if ((error as Error)?.name === "AbortError") return;
      block.setCell(kind, provider, targetLanguageCode, {
        status: "error",
        message: (error as Error)?.message ?? "translation failed",
      });
    }
  }

  private renderFallbackCollapse(
    result: TranslationCellResult,
    targetLanguageCode: string,
    block: TranslationsBlockHandle,
    fallbackState: FallbackCollapseState,
  ): void {
    if (!fallbackState.collapsed) {
      fallbackState.collapsed = true;
      fallbackState.fallback = block.collapseToFallback("google (fallback)");
    }

    fallbackState.fallback?.setCell(targetLanguageCode, this.toCellState(result));
  }

  private toCellState(result: TranslationCellResult): TranslationsBlockCellState {
    if (result.notConfigured) return { status: "not-configured" };
    if (result.errorMessage) return { status: "error", message: result.errorMessage };
    if (result.candidates.length === 0) return { status: "empty" };

    const maxCandidates = state.settings.maxCandidatesPerCell;
    const candidates = maxCandidates > 0 ? result.candidates.slice(0, maxCandidates) : result.candidates;
    return {
      status: "ok",
      candidates: candidates.map(({ text, context }) => ({ text, gloss: context })),
    };
  }

  // SA-12: both kinds disabled (or neither carries a selected provider) —
  // told explicitly, rather than mounting a translations block with zero
  // rows, which would read as a silent failure.
  private showNothingConfiguredTooltip(targetNode: AbortableElement): void {
    this.deleteActiveTooltip();
    if (!document.body.contains(targetNode)) return;

    const subtitlesContainer = document.querySelector<HTMLElement>(this.siteAdapter.captionWindowSelector);
    if (!subtitlesContainer) return;

    const tooltip = document.createElement("div");
    tooltip.className = TOOLTIP_CLASS;
    tooltip.style.visibility = "hidden";
    tooltip.textContent = "Nothing is configured — enable translation or dictionary in Settings.";

    const container = document.fullscreenElement ? document.fullscreenElement : document.body;
    container.appendChild(tooltip);
    this.positionTooltip(targetNode, tooltip, subtitlesContainer);
  }

  private async showNotificationTooltip(text: string) {
    if (!state.settings.showNotifications) return;

    const previousTooltip = document.querySelector<HTMLElement>(`.${NOTIFICATION_TOOLTIP_CLASS}`);
    if (previousTooltip) {
      previousTooltip.remove();
    }

    const tooltip = document.createElement("div");
    tooltip.className = NOTIFICATION_TOOLTIP_CLASS;
    tooltip.textContent = text;

    tooltip.style.visibility = "hidden";

    const container = document.fullscreenElement ? document.fullscreenElement : document.body;

    container.appendChild(tooltip);

    this.positionNotificationTooltip(tooltip);

    setTimeout(() => {
      tooltip.remove();
    }, 2000);
  }

  private positionNotificationTooltip(tooltip: HTMLDivElement) {
    const video = this.siteAdapter.getBoundingContainer();

    if (!video) return;

    const rectVideo = video.getBoundingClientRect();

    tooltip.style.position = "absolute";
    tooltip.style.left = `${rectVideo.left + 65}px`;
    tooltip.style.top = `${rectVideo.top + 40}px`;

    tooltip.style.visibility = "visible";
  }

  private positionTooltip(
    anchorWordNode: HTMLElement,
    tooltip: HTMLDivElement,
    subtitlesContainer: HTMLElement
  ) {
    // Hide tooltip during positioning calculations
    tooltip.style.visibility = "hidden";
    tooltip.style.position = "absolute";

    const video = this.siteAdapter.getBoundingContainer();
    if (!video) return;

    const TOOLTIP_MARGIN = 10;
    const TOOLTIP_GAP = 5;

    // Get bounding rectangles for video, anchor word, and subtitles container
    const videoRect = video.getBoundingClientRect();
    const rectAnchorWord = anchorWordNode.getBoundingClientRect();
    const rectSubtitlesContainer = subtitlesContainer.getBoundingClientRect();

    // Set maximum width to fit within video bounds
    const maxTooltipWidth = videoRect.width - (TOOLTIP_MARGIN * 2);
    tooltip.style.maxWidth = `${maxTooltipWidth}px`;
    tooltip.style.width = "auto";
    tooltip.style.boxSizing = "border-box";
    tooltip.style.overflowWrap = "break-word";

    // Set initial horizontal position aligned with anchor word
    tooltip.style.left = `${rectAnchorWord.left + window.scrollX}px`;

    // Position tooltip above or below subtitles based on screen location — the
    // block grows downward (D2), so this is the one axis that still needs
    // flipping to stay clear of the subtitle band.
    const tooltipHeight = tooltip.offsetHeight;
    let topPosition;
    if (isCaptionWindowInUpperHalf(this.siteAdapter.captionContainerSelector, this.siteAdapter.captionWindowSelector)) {
      topPosition = rectSubtitlesContainer.bottom + TOOLTIP_GAP + window.scrollY;
    } else {
      topPosition = rectSubtitlesContainer.top - tooltipHeight - TOOLTIP_GAP + window.scrollY;
    }
    tooltip.style.top = `${topPosition}px`;

    const tooltipRect = tooltip.getBoundingClientRect();

    const minLeft = videoRect.left + TOOLTIP_MARGIN;
    const maxRight = videoRect.right - TOOLTIP_MARGIN;

    let newLeft = tooltipRect.left;

    // Shift left if tooltip extends beyond right edge
    if (tooltipRect.right > maxRight) {
      newLeft -= (tooltipRect.right - maxRight);
    }

    // Ensure tooltip doesn't go beyond left edge
    if (newLeft < minLeft) {
      newLeft = minLeft;
    }

    // Apply final position and show tooltip
    tooltip.style.left = `${newLeft + window.scrollX}px`;
    tooltip.style.visibility = "visible";
  }

  private updateSelectedWords = (selectedNode: HTMLElement) => {
    const selectedWordIndex = parseInt(selectedNode.getAttribute(DATA_ATTRIBUTES.INDEX) ?? "0", 10);

    if (this.firstSelectedWordNode) {
      const firstWordIndex = parseInt(this.firstSelectedWordNode.getAttribute(DATA_ATTRIBUTES.INDEX) ?? "0", 10);
      if (selectedWordIndex < firstWordIndex) {
        this.firstSelectedWordNode = selectedNode;
      }
    } else {
      this.firstSelectedWordNode = selectedNode;
    }

    if (this.lastSelectedWordNode) {
      const lastWordIndex = parseInt(this.lastSelectedWordNode.getAttribute(DATA_ATTRIBUTES.INDEX) ?? "0", 10);
      if (selectedWordIndex > lastWordIndex) {
        this.lastSelectedWordNode = selectedNode;
      }
    } else {
      this.lastSelectedWordNode = selectedNode;
    }

    const words = document.querySelectorAll(`.${TOOLTIP_WORD_CLASS}`);
    const firstWordIndex = parseInt(this.firstSelectedWordNode.getAttribute(DATA_ATTRIBUTES.INDEX) ?? "0", 10);
    const lastWordIndex = parseInt(this.lastSelectedWordNode.getAttribute(DATA_ATTRIBUTES.INDEX) ?? "0", 10);

    words.forEach((word) => {
      if (!(word instanceof HTMLElement)) return;
      const wordIndex = parseInt(word.getAttribute(DATA_ATTRIBUTES.INDEX) ?? "0", 10);

      if (wordIndex >= firstWordIndex && wordIndex <= lastWordIndex) {
        this.selectedWordsNodes.add(word);
        word.classList.add(TOOLTIP_SELECTED_WORD_CLASS);
      }
    });
  };

  public clearSelectedWords = () => {
    this.firstSelectedWordNode = null;
    this.lastSelectedWordNode = null;
    this.selectedWordsNodes.forEach((word) => word.classList.remove(TOOLTIP_SELECTED_WORD_CLASS));
    this.selectedWordsNodes.clear();
  };

  /**
   * D5: a plain click opens the capture surface prefilled with the hovered
   * word(s); `Shift+click` saves to the local dictionary, which is what a
   * plain click used to do. No setting chooses between them.
   */
  public handleWordClick(shiftKey = false): void {
    if (shiftKey) {
      // Pre-existing behaviour, deliberately preserved: this returns
      // silently when no translation has resolved yet (K7).
      void this.saveTranslationToDictionary();
      return;
    }
    this.openCaptureForHoveredWords();
  }

  /**
   * The hovered/selected words, in document order, as one string — the single
   * assembly used both for what is translated and for what the capture
   * surface is prefilled with. Empty spans are dropped, so a selection
   * carrying one never produces a doubled separator.
   */
  private hoveredText(): string {
    const sortedWordNodes = Array.from(this.selectedWordsNodes).sort((a, b) => {
      const aIndex = parseInt(a.getAttribute(DATA_ATTRIBUTES.INDEX) ?? "0", 10);
      const bIndex = parseInt(b.getAttribute(DATA_ATTRIBUTES.INDEX) ?? "0", 10);
      return aIndex - bIndex;
    });
    return sortedWordNodes
      .map((wordNode) => wordNode.textContent?.trim() || "")
      .filter(Boolean)
      .join(" ")
      .trim();
  }

  private openCaptureForHoveredWords(): void {
    if (!this.captureService) return;

    const text = this.hoveredText();
    // K7: with nothing hovered there is no word to prefill, so the surface
    // is not opened at all rather than opened empty. The capture path does
    // NOT wait on a resolved translation — the surface sends none.
    if (!text) return;

    const anchorNode = this.firstSelectedWordNode;
    const rect = anchorNode?.getBoundingClientRect();
    const anchorRect = rect
      ? { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom }
      : null;

    // K3: the provenance comes from CaptureService's own buildSource(), so a
    // clicked word carries exactly what a selection of that word carries —
    // video id, cue timecode, url and title — with no second implementation.
    this.captureService.openCaptureForText({ text, anchorElement: anchorNode, anchorRect });
  }

  public onWordEnter(target: HTMLElement): void {
    const t = target as AbortableElement;
    if (!this.selectedWordsNodes.has(target)) {
      this.updateSelectedWords(target);
    }
    this.showTooltip(t);
  }

  public onWordLeave(target: HTMLElement, shiftKey: boolean): void {
    const t = target as AbortableElement;
    if (t.abortController) {
      t.abortController.abort();
      delete t.abortController;
    }
    if (!shiftKey && !state.settings.alwaysMultipleSelection) {
      this.clearSelectedWords();
    }
    this.deleteActiveTooltip();
  }

  public handleWordMouseEnter = (event: PointerEvent) => {
    const target = event.target as AbortableElement;
    if (target.classList.contains(TOOLTIP_WORD_CLASS)) {
      this.onWordEnter(target);
    }
  };

  public handleWordMouseLeave = (event: PointerEvent) => {
    const target = event.target as AbortableElement;
    if (target.classList.contains(TOOLTIP_WORD_CLASS)) {
      this.onWordLeave(target, event.shiftKey);
    }
  };

  private isSameSavedTranslation = (translationData1: TranslationData, translationData2: TranslationData) => {
    return translationData1.sourceLanguageCode === translationData2.sourceLanguageCode &&
      translationData1.translatedText === translationData2.translatedText &&
      translationData1.originalText === translationData2.originalText &&
      translationData1.targetLanguageCode === translationData2.targetLanguageCode;
  };

  public saveTranslationToDictionary = async () => {
    const currentData = this.translationCore.currentTranslationData;
    if (!currentData) return;

    const savedTranslations = await this.storageService.get<TranslationData[]>("savedTranslations", "local");
    const savedTranslationsArray = savedTranslations || [];

    const newSavedTranslation: TranslationData  = {
      id: crypto.randomUUID(),
      ...currentData,
      timestamp: Date.now(),
    };

    // Remove the current translation from the saved translations array to avoid duplicates
    const filteredTranslations = savedTranslationsArray.filter((translation) => {
      return !this.isSameSavedTranslation(translation, newSavedTranslation);
    });

    filteredTranslations.unshift(newSavedTranslation);

    await this.storageService.set("savedTranslations", filteredTranslations, "local");
    this.showNotificationTooltip(chrome.i18n.getMessage("translationSaved"));
  };
}
