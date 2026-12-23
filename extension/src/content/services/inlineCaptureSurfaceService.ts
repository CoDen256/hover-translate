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
import { VideoController } from "../core/videoController.ts";
import { TrackedCue } from "./cueTrackerService.ts";
import { SegmentRecordingService, SegmentRecordingHandle } from "./segmentRecordingService.ts";

export interface SegmentSeed {
  cueStartMs: number;
  cueEndMs: number;
  /** false when `cueEndMs` is still an estimate — the cue hadn't ended yet. */
  exact: boolean;
  prev: TrackedCue | null;
  next: TrackedCue | null;
}

export interface CapturePrefill {
  text: string;
  context: string;
  source: CaptureSource;
  anchorRect: { left: number; right: number; top: number; bottom: number } | null;
  cueTimecodeLabel: string | null;
  /** segment-recording: null where no cue timing is known at all — the
   *  panel is then not offered (spec's "no cue is known" default). */
  segmentSeed: SegmentSeed | null;
  videoController: VideoController | null;
}

export interface ConfirmedAudio {
  /** AudioOutboxService entry id, already trimmed to the selection. */
  outboxId: string;
  selStartMs: number;
  selEndMs: number;
}

export type CaptureConfirmHandler = (payload: {
  selectedText: string;
  contextText: string;
  source: CaptureSource;
  type: NoteType;
  audio: ConfirmedAudio | null;
}) => void;

function formatClock(ms: number): string {
  const totalMs = Math.max(0, Math.round(ms));
  const minutes = Math.floor(totalMs / 60000);
  const seconds = ((totalMs % 60000) / 1000).toFixed(1).padStart(4, "0");
  return `${minutes}:${seconds}`;
}

function formatSeconds(ms: number): string {
  return `${(Math.max(0, ms) / 1000).toFixed(1)}s`;
}

const TRANSLATE_DEBOUNCE_MS = 400;

async function discardClip(id: string): Promise<void> {
  await chrome.runtime.sendMessage({ action: "discardSegmentClip", id }).catch(() => undefined);
}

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
  // segment-recording: the one in-flight take, if any — dismiss() cancels
  // it (and so restores the player) on every exit path, same as an
  // explicit Cancel click (S4).
  private segmentDisposeFn: (() => void) | null = null;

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

    // bug 2: `Send capture` (and its Ctrl/Cmd+Enter shortcut, wired below)
    // must not be reachable while a take is actively recording — resolving
    // the capture while `kind === "recording"` silently cancels the
    // in-progress recording (`resolveAudio()` short-circuits to null,
    // `dismiss()` -> `dispose()` -> `handle.cancel()`). `saveBtn` isn't
    // created yet at this point in `open()`, so the flag plus a deferred
    // apply below cover both orders.
    let saveBtnEl: HTMLButtonElement | null = null;
    // The whole form is locked with it: what is being recorded is for the
    // text as it stands. The button also says how much audio goes along.
    const applySegmentState = () => {
      const recording = segment?.isRecordingActive() ?? false;
      textArea.disabled = recording;
      contextArea.disabled = recording;
      chips.querySelectorAll("button").forEach((chip) => { chip.disabled = recording; });
      if (!saveBtnEl) return;
      saveBtnEl.disabled = recording;
      const audioMs = segment?.selectedAudioMs() ?? null;
      saveBtnEl.textContent = audioMs == null ? "Send capture" : `Send capture · ${formatSeconds(audioMs)} of audio`;
    };

    // segment-recording: the one-model [in, out]+pad panel. Returns null
    // audio getters when no cue is known or the operator opted out of the
    // fallback — the rest of the surface, and `confirm()` below, never has
    // to special-case that.
    const segment = this.buildSegmentPanel(prefill, () => applySegmentState());
    if (segment) {
      body.appendChild(segment.root);
      this.segmentDisposeFn = () => segment.dispose();
    }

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
    saveBtnEl = saveBtn;
    // The panel may already be mid-take by the time this runs (it's built
    // before `saveBtn` exists, above) — apply its current state now rather
    // than waiting for the next recording-state transition.
    applySegmentState();

    const keys = document.createElement("div");
    keys.className = "ns-keys";
    keys.innerHTML = `<span><kbd>Ctrl</kbd>/<kbd>Cmd</kbd>+<kbd>Enter</kbd> send</span><span><kbd>Enter</kbd> newline</span><span><kbd>Esc</kbd> dismiss</span>`;
    body.appendChild(keys);

    shadow.appendChild(root);

    let confirming = false;
    const confirm = () => {
      if (confirming) return;
      // bug 2: `saveBtn.disabled` already covers the mouse-click path, but
      // the Ctrl/Cmd+Enter shortcut below calls `confirm()` directly and
      // never checks it — this is the guard that actually matters.
      if (segment?.isRecordingActive()) return;
      confirming = true;
      saveBtn.disabled = true;
      // Resolves the current selection to a trimmed, durable audio-outbox
      // entry, or null with no take. If the clip cannot be prepared the panel
      // says so and the surface stays: sending again goes without audio, but
      // never behind the operator's back.
      (segment ? segment.resolveAudio() : Promise.resolve(null)).then((audio) => {
        if (this.host !== host) {
          // Dismissed while the clip was being prepared — nothing is sent.
          if (audio) discardClip(audio.outboxId);
          return;
        }
        const payload = {
          selectedText: text.trim(),
          contextText: context.trim(),
          source,
          type,
          audio,
        };
        this.dismiss();
        onConfirm(payload);
      }).catch(() => {
        confirming = false;
        applySegmentState();
      });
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
      if (this.host !== host) return;
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        this.dismiss();
        return;
      }
      // segment-recording 3.7: Alt+Shift+A — deliberately NOT Ctrl+R (the
      // browser's own reload) and distinct from the pill's global
      // Alt+Shift+R, which this surface never touches.
      if (event.altKey && event.shiftKey && !event.ctrlKey && !event.metaKey && event.key.toLowerCase() === "a") {
        if (segment?.triggerRecordShortcut()) {
          event.preventDefault();
          event.stopPropagation();
        }
      }
    };
    this.escapeKeydownHandler = onDocumentEscape;
    document.addEventListener("keydown", onDocumentEscape, true);

    textArea.focus();
  }

  /**
   * segment-recording tasks 2.2/3.1–3.8: the whole panel — one model
   * (`[in, out]` plus a pad, S2) rendered into the strip, the numeric
   * fields and the record button's cost, so none of the three can
   * disagree — through its four states (idle, recording, done, fail).
   *
   * Returns null when there is nothing to seed a span from and the
   * operator has not opted into the manual fallback (spec's "no cue is
   * known" default: offer nothing rather than guess), or when the page has
   * no video to record from at all.
   */
  private buildSegmentPanel(
    prefill: CapturePrefill,
    // bug 2: the panel is the only thing that knows when a take is
    // in-flight — the surface uses this to keep `Send capture` (and its
    // Ctrl/Cmd+Enter shortcut) from silently discarding it.
    onStateChange: () => void,
  ): {
    root: HTMLElement;
    dispose: () => void;
    resolveAudio: () => Promise<ConfirmedAudio | null>;
    triggerRecordShortcut: () => boolean;
    isRecordingActive: () => boolean;
    selectedAudioMs: () => number | null;
  } | null {
    const videoController = prefill.videoController;
    const settings = state.settings.segmentRecording;

    let seed = prefill.segmentSeed;
    if (!seed && settings.noCueFallback === "manual" && videoController?.hasVideo()) {
      const nowMs = videoController.currentTimeMs ?? 0;
      seed = { cueStartMs: nowMs, cueEndMs: nowMs + 2000, exact: false, prev: null, next: null };
    }
    if (!seed || !videoController) return null;

    const ORIGINAL_CUE_START = seed.cueStartMs;
    const ORIGINAL_CUE_END = seed.cueEndMs;
    const MIN_SPAN_MS = 100;

    let inMs = seed.cueStartMs;
    let outMs = seed.cueEndMs;
    let padBeforeMs = settings.padBeforeSeconds * 1000;
    let padAfterMs = settings.padAfterSeconds * 1000;
    const prevCue = seed.prev;
    const nextCue = seed.next;

    type PanelState =
      | { kind: "idle" }
      | { kind: "recording"; handle: SegmentRecordingHandle }
      | { kind: "done"; audioOutboxId: string; recordedDurationMs: number; leadMs: number; cueStartRel: number; cueEndRel: number; selStartMs: number; selEndMs: number; claimed: boolean }
      | { kind: "fail"; message: string };

    let panelState: PanelState = { kind: "idle" };
    let progressInterval: ReturnType<typeof setInterval> | null = null;
    // The surface can close while a message is in flight; nothing that comes
    // back afterwards may draw on the page, play, or keep a clip.
    let disposed = false;

    /** A clip nobody sent is not kept. */
    const dropClip = () => {
      if (panelState.kind === "done" && !panelState.claimed) discardClip(panelState.audioOutboxId);
    };

    const root = document.createElement("div");
    root.className = "ns-seg";

    const clearProgressInterval = () => {
      if (progressInterval) clearInterval(progressInterval);
      progressInterval = null;
    };

    // T-21 fix (bug A): the done-state preview player. The content script
    // cannot read the recorded blob out of IndexedDB itself (it runs in the
    // PAGE's origin, not the extension's — only background/offscreen share
    // that origin), so the bytes are fetched once via `getSegmentRecordingClip`
    // and played back on a plain `<audio>` element, manually clamped to the
    // current trim SELECTION (not the whole padded clip) rather than
    // trimmed into a sub-clip — simpler and exactly as correct per the task.
    let previewAudioEl: HTMLAudioElement | null = null;
    let previewObjectUrl: string | null = null;
    const disposePreview = () => {
      previewAudioEl?.pause();
      previewAudioEl = null;
      if (previewObjectUrl) {
        URL.revokeObjectURL(previewObjectUrl);
        previewObjectUrl = null;
      }
    };

    const hardCapMs = () => settings.hardCapSeconds * 1000;
    // There is nothing before 0:00 to pad with.
    const effectivePadBeforeMs = () => Math.min(padBeforeMs, inMs);
    const takeStartMs = () => inMs - effectivePadBeforeMs();
    const takeEndMs = () => outMs + padAfterMs;
    const takeCostMs = () => takeEndMs() - takeStartMs();

    const recordBtn = document.createElement("button");
    recordBtn.type = "button";
    recordBtn.className = "ns-btn ns-seg__record";

    // T-08/T-09 fix: clamped so `add prev`/`add next` (and the matching
    // strip-click) can never invert the span, regardless of what the cue
    // tracker returns — "this must never be possible" per the bug report.
    const extendToPrev = () => {
      if (!prevCue) return;
      inMs = Math.min(prevCue.startMs, outMs - MIN_SPAN_MS);
      reflow();
    };
    const extendToNext = () => {
      if (!nextCue) return;
      outMs = Math.max(nextCue.endMs, inMs + MIN_SPAN_MS);
      reflow();
    };

    // bug 1 fix: `reflow()` updates values and positions on the SAME
    // elements built once by `renderIdle()` below — it never touches
    // `root.innerHTML`. A drag handle that is never torn down never loses
    // the pointer capture it took on `pointerdown`, so a re-render mid-drag
    // can no longer stop routing `pointermove` to the handle.
    let nbStart = 0;
    let nbEnd = 0;
    let nbSpan = 1;
    const pct = (ms: number) => `${Math.min(100, Math.max(0, ((ms - nbStart) / nbSpan) * 100))}%`;

    let headSpan: HTMLElement;
    let headCost: HTMLElement;
    let provenance: HTMLElement;
    let strip: HTMLElement;
    let inInput: HTMLInputElement;
    let outInput: HTMLInputElement;
    let noteEl: HTMLElement;
    let recordLead: HTMLElement;
    let recordCost: HTMLElement;
    const blockSpecs: { el: HTMLElement; start: () => number; end: () => number; text?: () => string }[] = [];
    const handleSpecs: { el: HTMLElement; pos: () => number }[] = [];
    const padChipSpecs: { el: HTMLElement; seconds: number }[] = [];

    const reflow = () => {
      nbStart = Math.min(prevCue?.startMs ?? Math.max(0, inMs - 3000), takeStartMs());
      nbEnd = Math.max(nextCue?.endMs ?? outMs + 3000, outMs + padAfterMs);
      nbSpan = Math.max(1, nbEnd - nbStart);

      blockSpecs.forEach(({ el, start, end, text }) => {
        const s = start();
        const e = end();
        el.style.left = pct(s);
        el.style.width = `${Math.max(0, ((Math.min(e, nbEnd) - Math.max(s, nbStart)) / nbSpan) * 100)}%`;
        if (text) el.textContent = text();
      });
      handleSpecs.forEach(({ el, pos }) => { el.style.left = pct(pos()); });

      const overCap = takeCostMs() > hardCapMs();
      // T-02/T-04 fix: the header span is now the SAME padded value the
      // cost readout costs out (design.md S2 — one model, rendered more
      // than once, so the two can never disagree), and a separate
      // read-only provenance line cross-checks it against the un-padded
      // cue, per acceptance T-02.
      headSpan.textContent = `${formatClock(takeStartMs())} – ${formatClock(takeEndMs())}`;
      headCost.textContent = formatSeconds(takeCostMs());
      provenance.textContent = `cue (un-padded, read-only): ${formatClock(ORIGINAL_CUE_START)} – ${formatClock(ORIGINAL_CUE_END)}`;

      inInput.value = formatClock(inMs);
      outInput.value = formatClock(outMs);

      padChipSpecs.forEach(({ el, seconds }) => {
        el.setAttribute("aria-pressed", String(padBeforeMs === seconds * 1000 && padAfterMs === seconds * 1000));
      });
      noteEl.textContent = `Pad is recorded but not sent — ${formatSeconds(effectivePadBeforeMs())} before, ${formatSeconds(padAfterMs)} after.`;

      recordBtn.disabled = overCap;
      recordLead.textContent = overCap ? "Over the configured limit" : "Record segment";
      recordCost.textContent = `${formatSeconds(takeCostMs())} of playback`;

      // 3.3: the same [in,out]+pad value, marked a fourth time on the
      // page's own scrub bar, so the surface and the page agree.
      videoController.markSpan(takeStartMs(), takeEndMs());
    };

    const renderIdle = () => {
      clearProgressInterval();
      disposePreview();
      root.innerHTML = "";
      root.className = "ns-seg";
      blockSpecs.length = 0;
      handleSpecs.length = 0;
      padChipSpecs.length = 0;

      const head = document.createElement("div");
      head.className = "ns-seg__head";
      head.innerHTML = "<span class=\"ns-seg__key\">segment</span>";
      headSpan = document.createElement("span");
      headSpan.className = "ns-seg__span";
      headCost = document.createElement("span");
      headCost.className = "ns-seg__cost";
      head.append(headSpan, headCost);
      root.appendChild(head);

      // T-02: read-only provenance — the un-padded cue, to cross-check
      // against the padded span above. Never editable, never the thing any
      // affordance moves (S3 — only the pad handles and the handles below
      // can move; this is "the fact the page proved").
      provenance = document.createElement("p");
      provenance.className = "ns-segnote ns-seg__provenance";
      root.appendChild(provenance);

      // the strip — the cue neighbourhood, drawn to scale
      strip = document.createElement("div");
      strip.className = "ns-strip";

      const addBlock = (
        start: () => number,
        end: () => number,
        className: string,
        opts?: { title?: string; onClick?: () => void; text?: () => string },
      ) => {
        const el = document.createElement("div");
        el.className = className;
        if (opts?.title) el.title = opts.title;
        if (opts?.onClick) {
          el.addEventListener("click", opts.onClick);
          el.setAttribute("role", "button");
          el.tabIndex = 0;
        }
        strip.appendChild(el);
        blockSpecs.push({ el, start, end, text: opts?.text });
        return el;
      };

      // T-09: the adjacent cue drawn as its own clickable block in the
      // strip's neighbourhood — the same action as the `add prev`/`add
      // next` buttons (S2: "the strip click is fast once known, and they
      // drive one action").
      if (prevCue) {
        addBlock(() => prevCue.startMs, () => prevCue.endMs, "ns-strip__nb", {
          title: "Extend the segment back over this cue",
          onClick: extendToPrev,
        });
      }
      if (nextCue) {
        addBlock(() => nextCue.startMs, () => nextCue.endMs, "ns-strip__nb", {
          title: "Extend the segment forward over this cue",
          onClick: extendToNext,
        });
      }
      addBlock(takeStartMs, () => inMs, "ns-strip__pad");
      addBlock(() => outMs, () => outMs + padAfterMs, "ns-strip__pad");
      addBlock(() => inMs, () => outMs, "ns-strip__core", { text: () => `cue · ${formatSeconds(outMs - inMs)}` });

      const makeHandle = (which: "in" | "out") => {
        const handle = document.createElement("div");
        handle.className = "ns-strip__h";
        handle.tabIndex = 0;
        handle.setAttribute("role", "slider");
        handle.setAttribute("aria-label", which === "in" ? "Segment in point" : "Segment out point");
        let dragging = false;
        const onMove = (clientX: number) => {
          const rect = strip.getBoundingClientRect();
          const ratio = rect.width > 0 ? (clientX - rect.left) / rect.width : 0;
          const ms = nbStart + ratio * nbSpan;
          if (which === "in") {
            inMs = Math.min(Math.max(nbStart, ms), outMs - MIN_SPAN_MS);
          } else {
            outMs = Math.max(Math.min(nbEnd, ms), inMs + MIN_SPAN_MS);
          }
          reflow();
        };
        handle.addEventListener("pointerdown", (event) => {
          dragging = true;
          handle.setPointerCapture(event.pointerId);
          event.preventDefault();
        });
        handle.addEventListener("pointermove", (event) => {
          if (dragging) onMove(event.clientX);
        });
        handle.addEventListener("pointerup", () => { dragging = false; });
        handle.addEventListener("lostpointercapture", () => { dragging = false; });
        handle.addEventListener("keydown", (event) => {
          const stepMs = event.shiftKey ? 1000 : 100;
          if (event.key === "ArrowLeft") {
            if (which === "in") inMs = Math.max(0, inMs - stepMs);
            else outMs = Math.max(inMs + MIN_SPAN_MS, outMs - stepMs);
            reflow();
          }
          if (event.key === "ArrowRight") {
            if (which === "in") inMs = Math.min(outMs - MIN_SPAN_MS, inMs + stepMs);
            else outMs += stepMs;
            reflow();
          }
        });
        handleSpecs.push({ el: handle, pos: () => (which === "in" ? inMs : outMs) });
        return handle;
      };
      strip.appendChild(makeHandle("in"));
      strip.appendChild(makeHandle("out"));
      root.appendChild(strip);

      // numeric fields — handles get you close, the fields land it
      const tcrow = document.createElement("div");
      tcrow.className = "ns-tcrow";
      const makeField = (label: string, getMs: () => number, setMs: (ms: number) => void) => {
        const wrap = document.createElement("span");
        wrap.className = "ns-tcfield";
        const lb = document.createElement("span");
        lb.className = "ns-tcfield__lb";
        lb.textContent = label;
        const input = document.createElement("input");
        input.value = formatClock(getMs());
        input.spellcheck = false;
        const nudge = (deltaMs: number) => { setMs(getMs() + deltaMs); reflow(); };
        input.addEventListener("change", () => {
          const match = /^(\d+):(\d+(?:\.\d+)?)$/.exec(input.value.trim());
          if (!match) { reflow(); return; }
          const ms = (Number(match[1]) * 60 + Number(match[2])) * 1000;
          setMs(ms);
          reflow();
        });
        const nudgeWrap = document.createElement("span");
        nudgeWrap.className = "ns-tcfield__nudge";
        const up = document.createElement("button");
        up.type = "button"; up.textContent = "▲";
        up.addEventListener("click", () => nudge(100));
        const down = document.createElement("button");
        down.type = "button"; down.textContent = "▼";
        down.addEventListener("click", () => nudge(-100));
        nudgeWrap.append(up, down);
        wrap.append(lb, input, nudgeWrap);
        return { wrap, input };
      };
      const inField = makeField("in", () => inMs, (ms) => { inMs = Math.max(0, Math.min(ms, outMs - MIN_SPAN_MS)); });
      const outField = makeField("out", () => outMs, (ms) => { outMs = Math.max(ms, inMs + MIN_SPAN_MS); });
      inInput = inField.input;
      outInput = outField.input;
      tcrow.append(inField.wrap, outField.wrap);
      const resetBtn = document.createElement("button");
      resetBtn.type = "button";
      resetBtn.className = "ns-mini";
      resetBtn.textContent = "Reset to cue";
      resetBtn.style.marginLeft = "auto";
      resetBtn.addEventListener("click", () => { inMs = ORIGINAL_CUE_START; outMs = ORIGINAL_CUE_END; reflow(); });
      tcrow.appendChild(resetBtn);
      root.appendChild(tcrow);

      // ± cue / pad chips
      const minibtns = document.createElement("div");
      minibtns.className = "ns-minibtns";
      const addPrevBtn = document.createElement("button");
      addPrevBtn.type = "button";
      addPrevBtn.className = "ns-mini";
      addPrevBtn.textContent = "⟨ add prev";
      addPrevBtn.disabled = !prevCue;
      addPrevBtn.addEventListener("click", extendToPrev);
      const addNextBtn = document.createElement("button");
      addNextBtn.type = "button";
      addNextBtn.className = "ns-mini";
      addNextBtn.textContent = "add next ⟩";
      addNextBtn.disabled = !nextCue;
      addNextBtn.addEventListener("click", extendToNext);
      minibtns.append(addPrevBtn, addNextBtn);
      [0.5, 1, 2].forEach((seconds) => {
        const chip = document.createElement("button");
        chip.type = "button";
        chip.className = "ns-mini";
        chip.textContent = `${seconds}s`;
        chip.addEventListener("click", () => { padBeforeMs = seconds * 1000; padAfterMs = seconds * 1000; reflow(); });
        minibtns.appendChild(chip);
        padChipSpecs.push({ el: chip, seconds });
      });
      root.appendChild(minibtns);

      noteEl = document.createElement("p");
      noteEl.className = "ns-segnote";
      root.appendChild(noteEl);

      if (!seed!.exact) {
        const estimateNote = document.createElement("p");
        estimateNote.className = "ns-segnote";
        estimateNote.textContent = "This cue has not been watched from start to finish, so its bounds are an estimate; adjust them if needed.";
        root.appendChild(estimateNote);
      }

      recordBtn.innerHTML = "";
      recordLead = Object.assign(document.createElement("span"), { className: "ns-seg__lead" });
      recordCost = Object.assign(document.createElement("span"), { className: "ns-seg__recost" });
      recordBtn.append(
        Object.assign(document.createElement("span"), { className: "ns-seg__dot" }),
        recordLead,
        recordCost,
      );
      root.appendChild(recordBtn);

      reflow();
    };

    const renderRecording = (handle: SegmentRecordingHandle) => {
      clearProgressInterval();
      disposePreview();
      root.innerHTML = "";
      root.className = "ns-seg ns-seg--armed";

      const head = document.createElement("div");
      head.className = "ns-seg__head";
      head.innerHTML = `<span class="ns-seg__key">recording</span><span class="ns-seg__span">${formatClock(takeStartMs())} – ${formatClock(takeEndMs())}</span>`;
      const remain = document.createElement("span");
      remain.className = "ns-seg__cost";
      head.appendChild(remain);
      root.appendChild(head);

      const recstate = document.createElement("div");
      recstate.className = "ns-recstate";
      recstate.innerHTML = "<span class=\"ns-seg__dot\"></span><span class=\"ns-recstate__clock\"></span>";
      const clockEl = recstate.querySelector<HTMLElement>(".ns-recstate__clock")!;
      root.appendChild(recstate);

      const prog = document.createElement("div");
      prog.className = "ns-prog";
      const fill = document.createElement("i");
      prog.appendChild(fill);
      root.appendChild(prog);

      const warn = document.createElement("div");
      warn.className = "ns-callout ns-callout--warn";
      warn.textContent = settings.muteDuringTake
        ? "Recording silently — the tab is not playing out loud."
        : "The tab is playing the segment out loud right now.";
      root.appendChild(warn);

      const actionsRow = document.createElement("div");
      actionsRow.style.display = "flex";
      actionsRow.style.gap = "6px";
      const cancelBtn = document.createElement("button");
      cancelBtn.type = "button";
      cancelBtn.className = "ns-btn ns-btn--danger";
      cancelBtn.style.flex = "1";
      cancelBtn.textContent = "Cancel & restore";
      cancelBtn.addEventListener("click", () => handle.cancel());
      actionsRow.appendChild(cancelBtn);
      root.appendChild(actionsRow);

      progressInterval = setInterval(() => {
        const elapsed = handle.startedAt === null ? 0 : Math.min(handle.totalMs, Date.now() - handle.startedAt);
        const pctDone = handle.totalMs > 0 ? (elapsed / handle.totalMs) * 100 : 100;
        fill.style.width = `${pctDone}%`;
        clockEl.textContent = `${formatSeconds(elapsed)} / ${formatSeconds(handle.totalMs)}`;
        remain.textContent = `${formatSeconds(handle.totalMs - elapsed)} left`;
      }, 100);
    };

    const renderDone = (s: Extract<PanelState, { kind: "done" }>) => {
      clearProgressInterval();
      disposePreview();
      videoController.clearSpanMark();
      root.innerHTML = "";
      root.className = "ns-seg ns-seg--done";

      const head = document.createElement("div");
      head.className = "ns-seg__head";
      head.innerHTML = "<span class=\"ns-seg__key\">audio</span>";
      const doneSpan = document.createElement("span");
      doneSpan.className = "ns-seg__span";
      head.appendChild(doneSpan);
      root.appendChild(head);

      const wf = document.createElement("div");
      wf.className = "ns-wf";
      const total = Math.max(1, s.recordedDurationMs);
      const pct = (ms: number) => `${Math.min(100, Math.max(0, (ms / total) * 100))}%`;
      const widthPct = (a: number, b: number) => `${Math.max(0, ((b - a) / total) * 100)}%`;

      const { cueStartRel, cueEndRel } = s;

      const padL = document.createElement("div");
      padL.className = "ns-wf__pad";
      padL.style.left = "0%"; padL.style.width = widthPct(0, cueStartRel);
      wf.appendChild(padL);
      const padR = document.createElement("div");
      padR.className = "ns-wf__pad";
      // minor cleanup: this is exactly the already-computed `cueEndRel` —
      // no need to re-derive it from `total` and the recorded duration.
      padR.style.left = pct(cueEndRel);
      padR.style.width = widthPct(cueEndRel, s.recordedDurationMs);
      wf.appendChild(padR);

      const sel = document.createElement("div");
      sel.className = "ns-wf__sel";
      wf.appendChild(sel);

      [cueStartRel, cueEndRel].forEach((ms) => {
        const mark = document.createElement("div");
        mark.className = "ns-wf__cue";
        mark.style.left = pct(ms);
        wf.appendChild(mark);
      });

      // bug 1 fix: as in renderIdle's strip, the drag handles below are
      // built once and only PATCHED (position + a couple of text nodes) on
      // every pointermove — never torn down mid-drag, so pointer capture
      // taken on `pointerdown` survives.
      const refreshSelection = () => {
        const selDurationMs = s.selEndMs - s.selStartMs;
        doneSpan.textContent = `${formatSeconds(selDurationMs)} of ${formatSeconds(s.recordedDurationMs)}`;
        sel.style.left = pct(s.selStartMs);
        sel.style.width = widthPct(s.selStartMs, s.selEndMs);
        startHandle.style.left = pct(s.selStartMs);
        endHandle.style.left = pct(s.selEndMs);
        onStateChange();
      };

      const makeHandle = (which: "start" | "end") => {
        const handle = document.createElement("div");
        handle.className = "ns-wf__h";
        handle.tabIndex = 0;
        let dragging = false;
        const onMove = (clientX: number) => {
          const rect = wf.getBoundingClientRect();
          const ratio = rect.width > 0 ? (clientX - rect.left) / rect.width : 0;
          const ms = Math.min(total, Math.max(0, ratio * total));
          if (which === "start") s.selStartMs = Math.min(ms, s.selEndMs - MIN_SPAN_MS);
          else s.selEndMs = Math.max(ms, s.selStartMs + MIN_SPAN_MS);
          refreshSelection();
        };
        handle.addEventListener("pointerdown", (event) => { dragging = true; handle.setPointerCapture(event.pointerId); event.preventDefault(); });
        handle.addEventListener("pointermove", (event) => { if (dragging) onMove(event.clientX); });
        handle.addEventListener("pointerup", () => { dragging = false; });
        handle.addEventListener("lostpointercapture", () => { dragging = false; });
        return handle;
      };
      const startHandle = makeHandle("start");
      const endHandle = makeHandle("end");
      wf.appendChild(startHandle);
      wf.appendChild(endHandle);
      root.appendChild(wf);

      refreshSelection();

      // T-21 fix (bug A): there was no playback control anywhere in this
      // done/trim-bar state — "Play the selection" must play exactly
      // [selStartMs, selEndMs], not the whole padded clip, matching what
      // the send control (and T-25/T-27 downstream) state as the final
      // duration. A plain `<audio>` element over the FULL recorded clip,
      // manually clamped by `currentTime`/`timeupdate` to the live
      // selection, rather than cutting a sub-clip up front — the selection
      // can still move (drag, Snap to cue) after playback starts, and
      // re-reading `s.selStartMs`/`s.selEndMs` on every tick means a drag
      // mid-playback is honoured immediately rather than stale.
      const playRow = document.createElement("div");
      playRow.className = "ns-minibtns";
      const playBtn = document.createElement("button");
      playBtn.type = "button";
      playBtn.className = "ns-mini ns-seg__play";
      playBtn.textContent = "▶ Play selection";
      let previewLoading = false;
      const setPreviewError = (msg: string) => {
        playBtn.disabled = false;
        playBtn.textContent = "▶ Play selection";
        playBtn.title = msg;
      };
      playBtn.addEventListener("click", async () => {
        if (previewLoading) return;
        if (!previewAudioEl) {
          previewLoading = true;
          playBtn.disabled = true;
          playBtn.textContent = "Loading…";
          try {
            const resp = await chrome.runtime.sendMessage({
              action: "getSegmentRecordingClip",
              id: s.audioOutboxId,
            }) as { success?: boolean; base64?: string; mimeType?: string; error?: string } | undefined;
            if (disposed || panelState !== s) return;
            if (!resp?.success || !resp.base64) throw new Error(resp?.error ?? "preview unavailable");
            // fix-loop-round-3 (T-21 root cause): the offscreen document
            // sends base64, not a raw ArrayBuffer — chrome.runtime.sendMessage
            // is JSON-only and an ArrayBuffer does not survive that trip (see
            // offscreen.ts's arrayBufferToBase64 comment). Decoding it back
            // into real bytes here is what makes the Blob decodable audio
            // instead of a webm-typed blob full of garbage.
            const binary = atob(resp.base64);
            const bytes = new Uint8Array(binary.length);
            for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
            const blob = new Blob([bytes], { type: resp.mimeType || "audio/webm" });
            previewObjectUrl = URL.createObjectURL(blob);
            const audio = new Audio(previewObjectUrl);
            audio.addEventListener("timeupdate", () => {
              if (audio.currentTime * 1000 >= s.leadMs + s.selEndMs) audio.pause();
            });
            audio.addEventListener("pause", () => { playBtn.textContent = "▶ Play selection"; });
            audio.addEventListener("ended", () => { playBtn.textContent = "▶ Play selection"; });
            previewAudioEl = audio;
          } catch (error) {
            previewLoading = false;
            setPreviewError(error instanceof Error ? error.message : "preview unavailable");
            return;
          }
          previewLoading = false;
          playBtn.disabled = false;
        }
        const audio = previewAudioEl;
        if (!audio) return;
        if (audio.paused) {
          // Restart from the selection start whenever we've drifted
          // outside the current [selStartMs, selEndMs) — a fresh play, the
          // boundary pause above, or the operator having dragged the
          // selection since the last take.
          const currentMs = audio.currentTime * 1000;
          if (currentMs < s.leadMs + s.selStartMs || currentMs >= s.leadMs + s.selEndMs) {
            audio.currentTime = (s.leadMs + s.selStartMs) / 1000;
          }
          audio.play().catch((error) => setPreviewError(error instanceof Error ? error.message : "playback failed"));
          playBtn.textContent = "⏸ Pause";
        } else {
          audio.pause();
        }
      });
      playRow.appendChild(playBtn);
      root.appendChild(playRow);

      const row = document.createElement("div");
      row.className = "ns-minibtns";
      const snapBtn = document.createElement("button");
      snapBtn.type = "button";
      snapBtn.className = "ns-mini";
      snapBtn.textContent = "Snap to cue";
      snapBtn.addEventListener("click", () => {
        s.selStartMs = cueStartRel;
        s.selEndMs = cueEndRel;
        refreshSelection();
      });
      const rerecordBtn = document.createElement("button");
      rerecordBtn.type = "button";
      rerecordBtn.className = "ns-mini";
      rerecordBtn.textContent = "Re-record";
      rerecordBtn.addEventListener("click", () => {
        // segment-recording 3.8 (builder's judgment): reopens with the
        // ORIGINAL cue, not the trim just made — the less surprising
        // reading, since the read-only provenance already shows the
        // original and a silently-widened default would disagree with it.
        inMs = ORIGINAL_CUE_START;
        outMs = ORIGINAL_CUE_END;
        dropClip();
        panelState = { kind: "idle" };
        renderIdle();
        onStateChange();
      });
      row.append(snapBtn, rerecordBtn);
      root.appendChild(row);
    };

    const renderFail = (message: string, restored: boolean) => {
      clearProgressInterval();
      disposePreview();
      videoController.clearSpanMark();
      root.innerHTML = "";
      root.className = "ns-seg ns-seg--fail";
      const head = document.createElement("div");
      head.className = "ns-seg__head";
      head.innerHTML = "<span class=\"ns-seg__key\">not recorded</span>";
      root.appendChild(head);
      const callout = document.createElement("div");
      callout.className = "ns-callout ns-callout--crit";
      callout.textContent = `${message}${restored ? " — the player was restored" : ""}. The capture itself is unaffected; send it without audio, or try the recording pill (Alt+Shift+R) instead.`;
      root.appendChild(callout);
      const retryBtn = document.createElement("button");
      retryBtn.type = "button";
      retryBtn.className = "ns-mini";
      retryBtn.textContent = "Try again";
      retryBtn.addEventListener("click", () => { panelState = { kind: "idle" }; renderIdle(); });
      root.appendChild(retryBtn);
    };

    recordBtn.addEventListener("click", () => {
      if (panelState.kind !== "idle" || recordBtn.disabled) return;
      const service = new SegmentRecordingService(videoController);
      const cueStartRel = effectivePadBeforeMs();
      const cueEndRel = cueStartRel + (outMs - inMs);
      const handle = service.run({
        spanStartMs: takeStartMs(),
        spanEndMs: takeEndMs(),
        mute: settings.muteDuringTake,
        restorePosition: settings.restorePosition,
      });
      panelState = { kind: "recording", handle };
      onStateChange();
      renderRecording(handle);
      handle.outcome.then((outcome) => {
        if (disposed) {
          if (outcome.audioOutboxId) discardClip(outcome.audioOutboxId);
          return;
        }
        if (outcome.success && outcome.audioOutboxId) {
          const recordedDurationMs = outcome.recordedDurationMs ?? handle.totalMs;
          const full = settings.defaultSelection === "full";
          const doneState: PanelState = {
            kind: "done",
            audioOutboxId: outcome.audioOutboxId,
            recordedDurationMs,
            leadMs: outcome.leadMs ?? 0,
            cueStartRel,
            cueEndRel: Math.min(cueEndRel, recordedDurationMs),
            claimed: false,
            selStartMs: full ? 0 : cueStartRel,
            selEndMs: full ? recordedDurationMs : Math.min(cueEndRel, recordedDurationMs),
          };
          panelState = doneState;
          renderDone(doneState);
        } else if (outcome.cancelled) {
          panelState = { kind: "idle" };
          renderIdle();
        } else {
          panelState = { kind: "fail", message: outcome.error ?? "recording failed" };
          renderFail(panelState.message, outcome.restored ?? false);
        }
        onStateChange();
      });
    });

    renderIdle();

    return {
      root,
      dispose: () => {
        disposed = true;
        dropClip();
        clearProgressInterval();
        disposePreview();
        videoController.clearSpanMark();
        if (panelState.kind === "recording") panelState.handle.cancel();
      },
      resolveAudio: async () => {
        if (panelState.kind !== "done") return null;
        const taken = panelState;
        const { audioOutboxId, leadMs, selStartMs, selEndMs } = taken;
        taken.claimed = true;
        return chrome.runtime.sendMessage({
          action: "trimSegmentRecording",
          id: audioOutboxId,
          selStartMs: leadMs + selStartMs,
          selEndMs: leadMs + selEndMs,
        }).then((resp: { success?: boolean; id?: string; durationMs?: number } | undefined) => {
          if (!resp?.success || !resp.id) throw new Error("trim failed");
          return { outboxId: resp.id, selStartMs: 0, selEndMs: resp.durationMs ?? (selEndMs - selStartMs) };
        }).catch((error) => {
          discardClip(audioOutboxId);
          if (!disposed) {
            panelState = { kind: "fail", message: "The clip could not be prepared, so nothing was sent yet" };
            renderFail(panelState.message, false);
          }
          throw error;
        });
      },
      triggerRecordShortcut: () => {
        if (panelState.kind !== "idle" || recordBtn.disabled) return false;
        recordBtn.click();
        return true;
      },
      isRecordingActive: () => panelState.kind === "recording",
      selectedAudioMs: () => (panelState.kind === "done" ? panelState.selEndMs - panelState.selStartMs : null),
    };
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
    this.segmentDisposeFn?.();
    this.segmentDisposeFn = null;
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
