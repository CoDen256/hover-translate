import translationsBlockCss from "../../common/ui/translationsBlock/translationsBlock.css?raw";
import { CAPTURE_SURFACE_HOST_ATTR } from "../consts/consts.ts";
import noteSurfaceCss from "../../common/ui/noteSurface/noteSurface.css?raw";
import {
  createTranslationsBlock,
  TranslationsBlockHandle,
  uniformRows,
} from "../../common/ui/translationsBlock/buildTranslationsBlock.ts";
import { CaptureSource, NoteType } from "../../common/types/stabbur.ts";
// 7.5: one shared note-type list across all three note surfaces.
import { NOTE_TYPE_OPTIONS } from "../../common/consts/noteTypes.ts";
import { SmiaClient } from "../../common/translators/SmiaClient.ts";
import { SmiaNotConfiguredError } from "../../common/types/smia.ts";
import { toSmiaLanguageCode } from "../../common/consts/languageMapping.ts";
import { state } from "../state/stateManager.ts";
import { applyNoteSurfaceSizing, noteSurfaceWidth } from "../../common/ui/surfaceSizing.ts";
import { pointerPosition } from "../state/pointerTracker.ts";

export interface CapturePrefill {
  text: string;
  context: string;
  source: CaptureSource;
  anchorRect: { left: number; right: number; top: number; bottom: number } | null;
  cueTimecodeLabel: string | null;
}

export type CaptureConfirmHandler = (payload: {
  selectedText: string;
  contextText: string;
  source: CaptureSource;
  type: NoteType;
}) => void;

const TRANSLATE_DEBOUNCE_MS = 400;

export class InlineCaptureSurfaceService {
  private host: HTMLDivElement | null = null;
  private translateAbortController: AbortController | null = null;
  private debounceHandle: ReturnType<typeof setTimeout> | null = null;
  private block: TranslationsBlockHandle | null = null;
  private smiaClient = new SmiaClient();
  // Installed only while the surface is open — see the comment at its
  // installation in open(), and its single removal point in dismiss().
  private escapeKeydownHandler: ((event: KeyboardEvent) => void) | null = null;
  private resizeObserver: ResizeObserver | null = null;

  public open(prefill: CapturePrefill, onConfirm: CaptureConfirmHandler): void {
    this.dismiss();

    const host = document.createElement("div");
    host.setAttribute(CAPTURE_SURFACE_HOST_ATTR, "");
    host.style.all = "initial";
    host.style.position = "absolute";
    host.style.zIndex = "2147483647";
    // The surface is mounted before it is placed, because placement now
    // measures the real element (see position()). Hiding it until then keeps
    // the measurement pass from flashing at the un-placed position.
    host.style.visibility = "hidden";
    const container = document.fullscreenElement ?? document.body;
    container.appendChild(host);

    const shadow = host.attachShadow({ mode: "open" });
    const style = document.createElement("style");
    style.textContent = `${translationsBlockCss}\n${noteSurfaceCss}`;
    shadow.appendChild(style);

    this.host = host;

    let text = prefill.text;
    let context = prefill.context;
    let source: CaptureSource = { ...prefill.source };
    let type: NoteType = "word";
    let sourceCleared = false;

    const root = document.createElement("div");
    root.className = "ns";
    // The configured note-surface size and width (D3): the popover's own
    // chrome and its nested translations block scale together, the block via
    // the single `.ns-ref .tt` rule in noteSurface.css.
    applyNoteSurfaceSizing(root, state.tooltipTheme);
    const popover = document.createElement("div");
    popover.className = "ns-popover";
    root.appendChild(popover);

    const bar = document.createElement("div");
    bar.className = "ns-bar";
    bar.innerHTML = `<span class="ns-bar__name">hover-translate · capture</span><span class="ns-bar__rule"></span>`;
    // D6: the visible dismiss control the approved mockup specified
    // (inline-popup.html:894). Dismissing sends nothing and queues nothing —
    // it is exactly what Escape does.
    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "ns-bar__x";
    closeBtn.textContent = "esc";
    closeBtn.title = "Dismiss (Esc)";
    closeBtn.setAttribute("aria-label", "Dismiss capture");
    closeBtn.addEventListener("click", () => this.dismiss());
    bar.appendChild(closeBtn);
    popover.appendChild(bar);

    const body = document.createElement("div");
    body.className = "ns-body";
    popover.appendChild(body);

    // text
    const textField = document.createElement("div");
    textField.className = "ns-field";
    textField.innerHTML = `<label class="ns-label">Text</label>`;
    const textArea = document.createElement("textarea");
    textArea.className = "ns-textarea ns-textarea--text";
    textArea.value = text;
    textField.appendChild(textArea);
    body.appendChild(textField);

    // context
    const contextField = document.createElement("div");
    contextField.className = "ns-field";
    contextField.innerHTML = `<label class="ns-label">Context <span style="text-transform:none;letter-spacing:normal;font-weight:400">(optional)</span></label>`;
    const contextArea = document.createElement("textarea");
    contextArea.className = "ns-textarea ns-textarea--context";
    contextArea.value = context;
    contextField.appendChild(contextArea);
    body.appendChild(contextField);

    // type chips
    const typeField = document.createElement("div");
    typeField.className = "ns-field";
    typeField.innerHTML = `<label class="ns-label">Type</label>`;
    const chips = document.createElement("div");
    chips.className = "ns-chips";
    NOTE_TYPE_OPTIONS.forEach((option) => {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "ns-chip";
      chip.textContent = option.label;
      chip.setAttribute("aria-pressed", String(option.value === type));
      chip.addEventListener("click", () => {
        type = option.value;
        chips.querySelectorAll(".ns-chip").forEach((el) => el.setAttribute("aria-pressed", "false"));
        chip.setAttribute("aria-pressed", "true");
      });
      chips.appendChild(chip);
    });
    typeField.appendChild(chips);
    body.appendChild(typeField);

    // source disclosure
    const src = document.createElement("div");
    src.className = "ns-src";
    const srcLine = document.createElement("button");
    srcLine.type = "button";
    srcLine.className = "ns-src__line";
    const srcLabel = document.createElement("span");
    srcLabel.className = "ns-src__val";
    const srcCaret = document.createElement("span");
    srcCaret.className = "ns-src__caret";
    srcCaret.textContent = "›";
    const srcKey = document.createElement("span");
    srcKey.className = "ns-src__key";
    srcKey.textContent = "source";
    srcLine.append(srcCaret, srcKey, srcLabel);
    src.appendChild(srcLine);

    const srcPanel = document.createElement("div");
    srcPanel.className = "ns-src__panel";
    const srcGrid = document.createElement("div");
    srcGrid.className = "ns-src__grid";
    const urlInput = document.createElement("input");
    urlInput.className = "ns-input";
    urlInput.value = source.web ?? source.url ?? "";
    const titleInput = document.createElement("input");
    titleInput.className = "ns-input";
    titleInput.value = source.title ?? "";
    srcGrid.append(urlInput, titleInput);

    if (prefill.cueTimecodeLabel) {
      const cue = document.createElement("div");
      cue.className = "ns-src__cue";
      cue.innerHTML = `<span>${prefill.cueTimecodeLabel}</span><span class="ro">read-only</span>`;
      srcGrid.appendChild(cue);
    }

    const clearBtn = document.createElement("button");
    clearBtn.type = "button";
    clearBtn.className = "ns-src__clear";
    clearBtn.textContent = "Clear source";
    srcGrid.appendChild(clearBtn);
    srcPanel.appendChild(srcGrid);
    src.appendChild(srcPanel);
    body.appendChild(src);

    const renderSourceLabel = () => {
      if (sourceCleared) {
        srcLabel.textContent = "cleared";
        return;
      }
      srcLabel.innerHTML = "";
      const b = document.createElement("b");
      b.textContent = source.title || source.web || "this page";
      srcLabel.appendChild(b);
    };
    renderSourceLabel();

    srcLine.addEventListener("click", () => src.classList.toggle("is-open"));
    clearBtn.addEventListener("click", () => {
      sourceCleared = true;
      source = {};
      urlInput.value = "";
      titleInput.value = "";
      renderSourceLabel();
    });
    urlInput.addEventListener("input", () => { source = { ...source, web: urlInput.value }; renderSourceLabel(); });
    titleInput.addEventListener("input", () => { source = { ...source, title: titleInput.value }; renderSourceLabel(); });

    // translations (reference only)
    const ref = document.createElement("div");
    ref.className = "ns-ref";
    const refHead = document.createElement("div");
    refHead.className = "ns-ref__head";
    const refTitle = document.createElement("span");
    refTitle.className = "ns-ref__title";
    refTitle.textContent = "Translations (reference only, not sent)";
    const translateBtn = document.createElement("button");
    translateBtn.type = "button";
    translateBtn.className = "ns-btn";
    translateBtn.textContent = "Translate";
    refHead.append(refTitle, translateBtn);
    ref.appendChild(refHead);
    const blockHost = document.createElement("div");
    ref.appendChild(blockHost);
    body.appendChild(ref);

    // smia-api-realignment: this surface's translations are reference-only
    // (never sent) and stay machine-translation-only — outside this
    // change's Impact list, which scopes the two-kind matrix to the hover
    // tooltip (tooltipService.ts).
    const mtProviders = () => state.settings.machineTranslation.providers.length
      ? state.settings.machineTranslation.providers : ["google"];
    const mtLanguages = () => state.settings.machineTranslation.targetLanguages.length
      ? state.settings.machineTranslation.targetLanguages : ["en"];

    const mountBlock = () => {
      const providers = mtProviders();
      const targetLanguages = mtLanguages();
      const handle = createTranslationsBlock({
        languages: targetLanguages,
        rows: uniformRows("machineTranslation", providers, targetLanguages),
      });
      this.block = handle;
      blockHost.replaceChildren(handle.root);
      if (!text.trim()) handle.setWaiting("waiting for text");
    };

    const runTranslate = () => {
      this.translateAbortController?.abort();
      mountBlock();
      if (!text.trim()) return;
      const block = this.block;
      if (!block) return;

      const abortController = new AbortController();
      this.translateAbortController = abortController;
      const providers = mtProviders();
      const targetLanguages = mtLanguages();

      providers.forEach((provider) => {
        targetLanguages.forEach((lang) => {
          this.smiaClient.translate({
            text: text.trim(),
            from: toSmiaLanguageCode(state.settings.sourceLanguageCode),
            to: toSmiaLanguageCode(lang),
            provider,
            signal: abortController.signal,
          }).then((result) => {
            if (abortController.signal.aborted) return;
            block.setCell("machineTranslation", provider, lang, {
              status: "ok",
              candidates: result.candidates.map((c) => ({ text: c.text, gloss: c.context })),
            });
          }).catch((error) => {
            if (abortController.signal.aborted) return;
            if (error instanceof SmiaNotConfiguredError) {
              block.setCell("machineTranslation", provider, lang, { status: "not-configured" });
              return;
            }
            block.setCell("machineTranslation", provider, lang, {
              status: "error",
              message: (error as Error)?.message ?? "translation failed",
            });
          });
        });
      });
    };

    const scheduleTranslate = () => {
      if (this.debounceHandle) clearTimeout(this.debounceHandle);
      if (!text.trim()) {
        this.translateAbortController?.abort();
        mountBlock();
        return;
      }
      this.debounceHandle = setTimeout(runTranslate, TRANSLATE_DEBOUNCE_MS);
    };

    translateBtn.addEventListener("click", runTranslate);
    mountBlock();
    // C15: translations are requested on open, without the operator asking.
    if (text.trim()) runTranslate();

    // actions + keycap footer
    const actions = document.createElement("div");
    actions.className = "ns-actions";
    const saveBtn = document.createElement("button");
    saveBtn.type = "button";
    saveBtn.className = "ns-btn ns-btn--primary";
    saveBtn.textContent = "Send capture";
    actions.appendChild(saveBtn);
    body.appendChild(actions);

    const keys = document.createElement("div");
    keys.className = "ns-keys";
    keys.innerHTML = `<span><kbd>Ctrl</kbd>/<kbd>Cmd</kbd>+<kbd>Enter</kbd> send</span><span><kbd>Enter</kbd> newline</span><span><kbd>Esc</kbd> dismiss</span>`;
    body.appendChild(keys);

    shadow.appendChild(root);

    const confirm = () => {
      const payload = {
        selectedText: text.trim(),
        contextText: context.trim(),
        source,
        type,
      };
      this.dismiss();
      onConfirm(payload);
    };

    const dismissOnEscape = () => this.dismiss();

    [textArea, contextArea].forEach((field) => {
      field.addEventListener("input", () => {
        text = textArea.value;
        context = contextArea.value;
        scheduleTranslate();
      });
      field.addEventListener("keydown", (event) => {
        if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
          event.preventDefault();
          confirm();
          return;
        }
        if (event.key === "Escape") {
          event.preventDefault();
          dismissOnEscape();
        }
      });
    });
    saveBtn.addEventListener("click", confirm);

    this.position(host, popover, prefill.anchorRect);
    host.style.visibility = "visible";

    // The surface's height is not final at open: translation cells fill in
    // asynchronously and the source disclosure expands. Re-place it only when
    // it has actually ended up outside the viewport, so content settling can
    // never leave "Send capture" below the fold, and a surface that already
    // fits is never moved under the operator.
    if (typeof ResizeObserver !== "undefined") {
      this.resizeObserver = new ResizeObserver(() => {
        if (this.host !== host) return;
        const rect = popover.getBoundingClientRect();
        if (rect.top >= 0 && rect.bottom <= window.innerHeight) return;
        this.position(host, popover, prefill.anchorRect);
      });
      this.resizeObserver.observe(popover);
    }

    // Any Escape outside the two fields also dismisses (C7).
    host.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        dismissOnEscape();
      }
    });

    // Focus is genuinely lost to the host page on some sites (YouTube moves it
    // back to BODY), so an Escape bound to the fields or to the shadow host
    // never arrives — the keypress is delivered to the page instead. While the
    // surface is open, a document-level capture-phase listener dismisses it
    // wherever focus sits, through the SAME dismiss() the close control calls,
    // so the two cannot diverge. It exists only while the surface is open:
    // dismiss() is the single removal point and every exit path goes through
    // it, so Escape is never swallowed when no surface is up.
    const onDocumentEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (this.host !== host) return;
      event.preventDefault();
      event.stopPropagation();
      this.dismiss();
    };
    this.escapeKeydownHandler = onDocumentEscape;
    document.addEventListener("keydown", onDocumentEscape, true);

    textArea.focus();
  }

  private position(
    host: HTMLDivElement,
    popover: HTMLDivElement,
    anchorRect: CapturePrefill["anchorRect"],
  ): void {
    const anchor = anchorRect ?? {
      left: pointerPosition.x,
      right: pointerPosition.x,
      top: pointerPosition.y,
      bottom: pointerPosition.y,
    };

    const GAP = 8;
    const MARGIN = 12;
    const viewportHeight = window.innerHeight;
    const maxHeight = Math.max(0, viewportHeight - MARGIN * 2);

    // The surface's height cannot be known from a literal: this package made
    // its text size (11–32px) and width (320–900px) operator-configurable, so
    // the only honest number is the one the laid-out element reports. The
    // element is already mounted (hidden) when this runs, so offsetHeight is
    // its true rendered height. Any previous clamp is lifted first, so what we
    // read is the natural height and not the clamped one.
    const bodyRegion = popover.querySelector<HTMLElement>(".ns-body");
    const bodyScrollTop = bodyRegion?.scrollTop ?? 0;
    popover.classList.remove("ns-popover--clamped");
    popover.style.removeProperty("--ns-max-h");
    let height = popover.offsetHeight;

    // Taller than the viewport — reachable at the top of the size range on a
    // short window. Clamp the shell to the viewport and let the body scroll
    // inside it, which keeps the bar pinned and the action row reachable,
    // instead of overflowing the host page where the action row ends up below
    // the fold.
    if (height > maxHeight) {
      popover.style.setProperty("--ns-max-h", `${maxHeight}px`);
      popover.classList.add("ns-popover--clamped");
      height = maxHeight;
    }
    if (bodyRegion) bodyRegion.scrollTop = bodyScrollTop;

    // The same configured width `.ns-popover` renders at — one value, read
    // twice, never two literals (sizing-and-surface-fixes 1.5).
    const popoverWidth = noteSurfaceWidth(state.tooltipTheme);

    let left = anchor.left + window.scrollX;
    // Viewport coordinates throughout; the scroll offset is added once, last.
    let top = anchor.bottom + GAP;

    // C4: flip above the cursor when there isn't room below. If it fits
    // neither below nor above, it still has to be fully visible, so it is
    // clamped to the viewport rather than left hanging off the bottom.
    if (top + height > viewportHeight - MARGIN) {
      const above = anchor.top - GAP - height;
      top = above >= MARGIN ? above : viewportHeight - MARGIN - height;
    }
    top = Math.max(MARGIN, Math.min(top, Math.max(MARGIN, viewportHeight - MARGIN - height)));

    if (left + popoverWidth > window.scrollX + window.innerWidth - MARGIN) {
      left = window.scrollX + window.innerWidth - MARGIN - popoverWidth;
    }
    if (left < window.scrollX + MARGIN) {
      left = window.scrollX + MARGIN;
    }

    host.style.left = `${left}px`;
    host.style.top = `${top + window.scrollY}px`;
  }

  public dismiss(): void {
    // The single removal point for everything open() installed outside the
    // host element. Every exit path (close control, Escape, a successful send
    // via confirm(), re-opening on another selection, dispose()) calls this,
    // and it is idempotent, so no listener survives a closed surface.
    if (this.escapeKeydownHandler) {
      document.removeEventListener("keydown", this.escapeKeydownHandler, true);
      this.escapeKeydownHandler = null;
    }
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.translateAbortController?.abort();
    this.translateAbortController = null;
    if (this.debounceHandle) clearTimeout(this.debounceHandle);
    this.debounceHandle = null;
    this.block = null;
    this.host?.remove();
    this.host = null;
  }

  public dispose(): void {
    this.dismiss();
  }
}
