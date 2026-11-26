import translationsBlockCss from "../../common/ui/translationsBlock/translationsBlock.css?raw";
import noteSurfaceCss from "../../common/ui/noteSurface/noteSurface.css?raw";
import {
  createTranslationsBlock,
  TranslationsBlockHandle,
} from "../../common/ui/translationsBlock/buildTranslationsBlock.ts";
import { CaptureSource, NoteType } from "../../common/types/stabbur.ts";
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

const NOTE_TYPE_OPTIONS: { value: NoteType; label: string }[] = [
  { value: "word", label: "Word" },
  { value: "expression", label: "Expression" },
  { value: "listening", label: "Listening" },
  { value: "pronunciation", label: "Pronunciation" },
  { value: "grammar", label: "Grammar" },
];

const TRANSLATE_DEBOUNCE_MS = 400;

export class InlineCaptureSurfaceService {
  private host: HTMLDivElement | null = null;
  private translateAbortController: AbortController | null = null;
  private debounceHandle: ReturnType<typeof setTimeout> | null = null;
  private block: TranslationsBlockHandle | null = null;
  private smiaClient = new SmiaClient();

  public open(prefill: CapturePrefill, onConfirm: CaptureConfirmHandler): void {
    this.dismiss();

    const host = document.createElement("div");
    host.style.all = "initial";
    host.style.position = "absolute";
    host.style.zIndex = "2147483647";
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

    const mountBlock = () => {
      const providers = state.settings.providers.length ? state.settings.providers : ["google"];
      const targetLanguages = state.settings.targetLanguages.length ? state.settings.targetLanguages : ["en"];
      const handle = createTranslationsBlock({
        languages: targetLanguages,
        providers,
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
      const providers = state.settings.providers.length ? state.settings.providers : ["google"];
      const targetLanguages = state.settings.targetLanguages.length ? state.settings.targetLanguages : ["en"];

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
            block.setCell(provider, lang, {
              status: "ok",
              candidates: result.candidates.map((c) => ({ text: c.text, gloss: c.context })),
            });
          }).catch((error) => {
            if (abortController.signal.aborted) return;
            if (error instanceof SmiaNotConfiguredError) {
              block.setCell(provider, lang, { status: "not-configured" });
              return;
            }
            block.setCell(provider, lang, {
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

    // Any Escape outside the two fields also dismisses (C7).
    host.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        dismissOnEscape();
      }
    });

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
    const estimatedHeight = Math.min(window.innerHeight - MARGIN * 2, 520);
    // The same configured width `.ns-popover` renders at — one value, read
    // twice, never two literals (sizing-and-surface-fixes 1.5).
    const popoverWidth = noteSurfaceWidth(state.tooltipTheme);

    let left = anchor.left + window.scrollX;
    let top = anchor.bottom + GAP + window.scrollY;

    // C4: flip above the cursor when there isn't room below.
    if (anchor.bottom + GAP + estimatedHeight > window.innerHeight - MARGIN) {
      top = anchor.top - GAP + window.scrollY - estimatedHeight;
      if (top < window.scrollY + MARGIN) {
        top = anchor.bottom + GAP + window.scrollY;
      }
    }

    if (left + popoverWidth > window.scrollX + window.innerWidth - MARGIN) {
      left = window.scrollX + window.innerWidth - MARGIN - popoverWidth;
    }
    if (left < window.scrollX + MARGIN) {
      left = window.scrollX + MARGIN;
    }

    host.style.left = `${left}px`;
    host.style.top = `${Math.max(top, window.scrollY + MARGIN)}px`;
    void popover;
  }

  public dismiss(): void {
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
