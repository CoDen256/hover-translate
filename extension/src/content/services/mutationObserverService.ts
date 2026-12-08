import {
  CAPTURE_SURFACE_HOST_ATTR,
  TOOLTIP_WORD_CLASS,
} from "../consts/consts";

import { SubtitleCore } from "../core/subtitleCore";
import { VideoController } from "../core/videoController";
import { TooltipService } from "./tooltipService.ts";
import { ISiteAdapter } from "../../common/adapters/ISiteAdapter.ts";
import { state } from "../state/stateManager.ts";

const CONFIG = {
  // Poll interval when the caption container hasn't appeared in the DOM yet.
  CONTAINER_POLL_INTERVAL: 1000,
  // How often to check that the observer is still alive.
  HEALTH_CHECK_INTERVAL: 30000,
  // How often to check for SPA navigation (pathname comparison).
  URL_POLL_INTERVAL: 3000,
} as const;

const LOG_MESSAGES = {
  HISTORY_METHODS_ERROR: "[MutationObserverService] Failed to override history methods:",
} as const;

export class MutationObserverService {
  private observer: MutationObserver;
  private urlObserver?: MutationObserver;
  // The node `observer` is currently bound to. A MutationObserver stays
  // attached to its target even after that node is removed from the document,
  // and silently never fires again — so we have to notice the swap ourselves.
  private observedContainer: Element | null = null;
  // Caption windows we've wired pointer listeners onto. Needed because a
  // window can reach us two ways — as an added node, or as one that already
  // existed when we bound to the container — and double-binding would fire
  // pause/resume twice per crossing.
  private boundWindows = new Set<Element>();
  // setInterval ID used while polling for the caption container to appear.
  private containerPollId: ReturnType<typeof setInterval> | null = null;
  private healthCheckId: ReturnType<typeof setInterval> | null = null;
  private urlPollId: ReturnType<typeof setInterval> | null = null;
  private lastSeekTime = 0;
  private currentHoveredWordSpan: HTMLElement | null = null;
  private wordLeaveTimeout: ReturnType<typeof setTimeout> | null = null;
  private originalPushState: History["pushState"] | null = null;

  constructor(
    private readonly subtitleCore: SubtitleCore,
    private readonly videoController: VideoController,
    private readonly tooltipService: TooltipService,
    private readonly siteAdapter: ISiteAdapter,
  ) {
    this.observer = new MutationObserver(this.handleMutations);

    this.startObserving();
    this.initVisibilityListener();
    this.initUrlObserver();

    if (this.siteAdapter.usePointerDelegation) {
      document.addEventListener("pointermove", this.handleDocumentPointerMove, { capture: true });
      document.addEventListener("click", this.handleDocumentClick, { capture: true });
    }
  }

  public dispose(): void {
    this.stopObserving();

    this.urlObserver?.disconnect();
    this.urlObserver = undefined;

    if (this.healthCheckId !== null) {
      clearInterval(this.healthCheckId);
      this.healthCheckId = null;
    }
    if (this.urlPollId !== null) {
      clearInterval(this.urlPollId);
      this.urlPollId = null;
    }
    if (this.wordLeaveTimeout !== null) {
      clearTimeout(this.wordLeaveTimeout);
      this.wordLeaveTimeout = null;
    }

    document.removeEventListener("visibilitychange", this.handleVisibilityChange);
    window.removeEventListener("pageshow", this.handlePageShow);
    window.removeEventListener("popstate", this.handleUrlChange);
    window.removeEventListener("hashchange", this.handleUrlChange);

    if (this.siteAdapter.usePointerDelegation) {
      document.removeEventListener("pointermove", this.handleDocumentPointerMove, { capture: true });
      document.removeEventListener("click", this.handleDocumentClick, { capture: true });
    }

    if (this.originalPushState) {
      history.pushState = this.originalPushState;
      this.originalPushState = null;
    }
  }

  private handleMutations = (mutations: MutationRecord[]): void => {
    mutations.forEach((mutation) => {
      if (mutation.type === "characterData") {
        this.handleCharacterDataMutation(mutation);
        return;
      }

      this.checkForNewWords(mutation);

      mutation.addedNodes.forEach((node) => {
        this.handleAddedNode(node);
      });

      mutation.removedNodes.forEach((node) => {
        this.handleRemovedNode(node);
      });
    });
  };

  private handleCharacterDataMutation(mutation: MutationRecord): void {
    const textNode = mutation.target;
    const parent = textNode.parentElement;
    if (!parent) return;

    if (parent.matches(this.siteAdapter.captionSegmentSelector)) {
      this.subtitleCore.splitCaptionIntoSpans(parent);
      return;
    }

    const segment = parent.closest(this.siteAdapter.captionSegmentSelector);
    if (segment instanceof HTMLElement) {
      this.subtitleCore.splitCaptionIntoSpans(segment);
    }
  }

  private checkForNewWords(mutation: MutationRecord): void {
    const hasNewWord = Array.from(mutation.addedNodes).some(
      (node) => node instanceof Element && node.classList.contains(TOOLTIP_WORD_CLASS)
    );

    if (hasNewWord) {
      this.tooltipService.clearSelectedWords();
      this.subtitleCore.setWordsIndexes();
    }
  }

  private handleAddedNode(node: Node): void {
    if (node instanceof Element) {
      if (node instanceof HTMLElement && node.matches(this.siteAdapter.captionSegmentSelector)) {
        this.subtitleCore.splitCaptionIntoSpans(node);
      }

      node.querySelectorAll(this.siteAdapter.captionSegmentSelector).forEach((segment) => {
        if (segment instanceof HTMLElement) {
          this.subtitleCore.splitCaptionIntoSpans(segment);
        }
      });

      if (this.siteAdapter.manageCaptionWindowWidth) {
        this.subtitleCore.updateCaptionWindowSize();
      }

      if (node.matches(this.siteAdapter.captionWindowSelector)) {
        this.bindCaptionWindow(node);
      }
    }

    if (node.nodeType === Node.TEXT_NODE) {
      const captionSegment = node.parentElement;
      if (captionSegment && captionSegment.matches(this.siteAdapter.captionSegmentSelector)) {
        this.subtitleCore.splitCaptionIntoSpans(captionSegment);
      }
    }
  }

  /**
   * Wires the pointer listeners a caption window needs: pause on enter, resume
   * and clear-selection on leave, scroll-to-replay.
   *
   * Must be callable for a window that ALREADY exists, not only one we saw
   * being added. Players that create the caption window once and reuse it for
   * the whole session (Jellyfin) never produce an addedNodes record for it, so
   * binding only from handleAddedNode left those windows with no listeners at
   * all — selections were never cleared when the cursor left the subtitle, and
   * scroll-to-replay did nothing.
   */
  private bindCaptionWindow(node: Element): void {
    if (this.boundWindows.has(node)) return;
    this.boundWindows.add(node);
    node.addEventListener("pointerenter", this.videoController.handleVideoPause);
    node.addEventListener("pointerleave", this.videoController.handleVideoPlay);
    node.addEventListener("pointerleave", this.subtitleCore.handlePointerLeaveOnCaptionWindow);
    node.addEventListener("wheel", this.handleCaptionWheel, { passive: false });
  }

  private unbindCaptionWindow(node: Element): void {
    this.boundWindows.delete(node);
    node.removeEventListener("pointerenter", this.videoController.handleVideoPause);
    node.removeEventListener("pointerleave", this.videoController.handleVideoPlay);
    node.removeEventListener("pointerleave", this.subtitleCore.handlePointerLeaveOnCaptionWindow);
    node.removeEventListener("wheel", this.handleCaptionWheel);
  }

  private handleRemovedNode(node: Node): void {
    if (node instanceof Element && node.matches(this.siteAdapter.captionWindowSelector)) {
      this.unbindCaptionWindow(node);
      this.tooltipService.deleteActiveTooltip();
      this.tooltipService.clearSelectedWords();
      if (this.siteAdapter.usePointerDelegation) {
        // Don't resume — user is likely still hovering. Reset tracking so the
        // next pointermove re-detects the new spans and re-pauses if needed.
        if (this.wordLeaveTimeout !== null) {
          clearTimeout(this.wordLeaveTimeout);
          this.wordLeaveTimeout = null;
        }
        this.currentHoveredWordSpan = null;
      } else {
        this.videoController.handleVideoPlay();
      }
    }
  }

  /**
   * Attaches the MutationObserver to the caption container.
   * If the container is not in the DOM yet, starts a 1s polling interval
   * that self-cancels the moment the container appears. Only one poll is
   * ever active at a time, so rapid calls (e.g. from URL changes) don't stack.
   */
  private startObserving(): void {
    this.stopObserving();

    const captionContainer = document.querySelector(this.siteAdapter.captionContainerSelector);
    if (captionContainer) {
      this.observedContainer = captionContainer;
      this.observer.observe(captionContainer, {
        childList: true,
        subtree: true,
        characterData: true,
      });
    }

    // Keep polling even once we're attached.
    //
    // Players that tear the caption container down on leaving the video and
    // build a fresh one on re-entry (Jellyfin does exactly this) would
    // otherwise leave us bound to a detached node forever: the observer never
    // fires again, and nothing is watching for its replacement. The old code
    // stopped polling on first success, so the second video of a session
    // silently had no subtitles at all.
    //
    // One querySelector per second is nothing next to getting this wrong.
    this.containerPollId = setInterval(() => {
      const container = document.querySelector(this.siteAdapter.captionContainerSelector);
      // Same node, still in the document: nothing to do.
      if (container === this.observedContainer && container?.isConnected) return;
      this.attachTo(container);
    }, CONFIG.CONTAINER_POLL_INTERVAL);
  }

  /** (Re)binds the observer to `container`, or detaches if it's gone. */
  private attachTo(container: Element | null): void {
    this.observer.disconnect();
    this.observedContainer = container;
    if (!container) return;
    this.observer.observe(container, {
      childList: true,
      subtree: true,
      characterData: true,
    });
    // Bind any caption window that already exists inside this container. On
    // players that reuse one window for the whole session this is the ONLY
    // place it ever gets listeners.
    if (container.matches(this.siteAdapter.captionWindowSelector)) {
      this.bindCaptionWindow(container);
    }
    container.querySelectorAll(this.siteAdapter.captionWindowSelector)
      .forEach((w) => this.bindCaptionWindow(w));

    // A fresh container may already hold a cue — split it now rather than
    // waiting for the next mutation, which could be seconds away.
    container.querySelectorAll(this.siteAdapter.captionSegmentSelector).forEach((segment) => {
      if (segment instanceof HTMLElement) this.subtitleCore.splitCaptionIntoSpans(segment);
    });
  }

  private handleCaptionWheel = (event: Event): void => {
    const seconds = state.settings.replaySeconds;
    if (!seconds) return;
    if ((event as WheelEvent).deltaY <= 0) return;
    event.preventDefault();
    event.stopPropagation();
    const now = Date.now();
    if (now - this.lastSeekTime < 400) return;
    this.lastSeekTime = now;
    this.videoController.seekBack(seconds);
  };

  private handleDocumentClick = (event: MouseEvent): void => {
    // `elementsFromPoint` sees through a shadow host, so a click on the open
    // capture surface's own chips or textarea would otherwise find the word
    // span underneath and reopen the surface, discarding the typed text.
    const target = event.target;
    if (target instanceof Element && target.closest(`[${CAPTURE_SURFACE_HOST_ATTR}]`)) return;

    const elements = document.elementsFromPoint(event.clientX, event.clientY);
    const wordSpan = elements.find(
      (el) => el instanceof HTMLElement && el.classList.contains(TOOLTIP_WORD_CLASS)
    );
    if (wordSpan) {
      this.tooltipService.handleWordClick(event.shiftKey);
    }
  };

  private handleDocumentPointerMove = (event: PointerEvent): void => {
    const elements = document.elementsFromPoint(event.clientX, event.clientY);
    const wordSpan = (elements.find(
      (el) => el instanceof HTMLElement && el.classList.contains(TOOLTIP_WORD_CLASS)
    ) ?? null) as HTMLElement | null;

    if (wordSpan !== null) {
      // Entering a word — cancel any pending leave debounce
      if (this.wordLeaveTimeout !== null) {
        clearTimeout(this.wordLeaveTimeout);
        this.wordLeaveTimeout = null;
      }
      if (wordSpan === this.currentHoveredWordSpan) return;
      if (this.currentHoveredWordSpan) {
        this.tooltipService.onWordLeave(this.currentHoveredWordSpan, event.shiftKey);
      }
      this.videoController.handleVideoPause();
      this.tooltipService.onWordEnter(wordSpan);
      this.currentHoveredWordSpan = wordSpan;
    } else if (this.currentHoveredWordSpan !== null && this.wordLeaveTimeout === null) {
      // Left all word spans — debounce to skip transient gaps between adjacent spans
      const shiftKey = event.shiftKey;
      this.wordLeaveTimeout = setTimeout(() => {
        this.wordLeaveTimeout = null;
        if (this.currentHoveredWordSpan) {
          this.tooltipService.onWordLeave(this.currentHoveredWordSpan, shiftKey);
          this.currentHoveredWordSpan = null;
        }
        this.videoController.handleVideoPlay();
      }, 80);
    }
  };

  private stopObserving(): void {
    this.observer.disconnect();
    this.boundWindows.forEach((w) => this.unbindCaptionWindow(w));
    this.boundWindows.clear();
    this.observedContainer = null;
    if (this.containerPollId !== null) {
      clearInterval(this.containerPollId);
      this.containerPollId = null;
    }
  }

  private handleVisibilityChange = (): void => {
    if (document.visibilityState === "visible") {
      this.startObserving();
    }
  };

  private handlePageShow = (event: PageTransitionEvent): void => {
    if (event.persisted) {
      this.startObserving();
    }
  };

  private initVisibilityListener(): void {
    document.addEventListener("visibilitychange", this.handleVisibilityChange);
    window.addEventListener("pageshow", this.handlePageShow);

    // Safety net: the poll above is what keeps us bound to the live container,
    // so the only thing to recover from here is the poll itself being gone.
    this.healthCheckId = setInterval(() => {
      if (this.containerPollId === null) this.startObserving();
    }, CONFIG.HEALTH_CHECK_INTERVAL);
  }

  /**
   * Detects SPA navigations and restarts the observer for the new page.
   *
   * history.replaceState is intentionally NOT overridden — sites like Netflix
   * call it dozens of times per second (tracking playback position), which
   * would cause startObserving() to be hammered and freeze the page.
   * pushState, popstate, hashchange, and title-mutation cover real navigations.
   */
  // Compare pathname only — ignores query-param changes (e.g. Netflix ?t=123).
  private lastUrlPath = document.location.pathname;

  private handleUrlChange = (): void => {
    const newPath = document.location.pathname;
    if (this.lastUrlPath !== newPath) {
      this.lastUrlPath = newPath;
      this.startObserving();
    }
  };

  private initUrlObserver(): void {
    // Title mutations fire on most SPA navigations.
    const titleElement = document.querySelector("title");
    if (titleElement) {
      this.urlObserver = new MutationObserver(this.handleUrlChange);
      this.urlObserver.observe(titleElement, { childList: true });
    }

    window.addEventListener("popstate", this.handleUrlChange);
    window.addEventListener("hashchange", this.handleUrlChange);

    const originalPushState = history.pushState;
    this.originalPushState = originalPushState;
    try {
      history.pushState = (...args: Parameters<History["pushState"]>) => {
        originalPushState.apply(history, args);
        this.handleUrlChange();
      };
    } catch (error) {
      console.error(LOG_MESSAGES.HISTORY_METHODS_ERROR, error);
    }

    // Periodic fallback for sites that navigate only via replaceState.
    this.urlPollId = setInterval(this.handleUrlChange, CONFIG.URL_POLL_INTERVAL);
  }
}