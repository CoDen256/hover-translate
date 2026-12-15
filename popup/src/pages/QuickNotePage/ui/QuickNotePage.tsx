import { FC, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Page } from "@/shared/ui/Page/Page.tsx";
import { useNotifications } from "@toolpad/core";

import { useStorage } from "@/shared/lib/hooks/useStorage.ts";
import { SettingsFormValues } from "@/pages/SettingsPage/model/types/schema.ts";
import { initialFormValues } from "@/pages/SettingsPage/model/consts/initialValues.ts";
import { StabburClient } from "@shared/services/StabburClient.ts";
import { SmiaClient } from "@shared/translators/SmiaClient.ts";
import { toSmiaLanguageCode, toStabburSourceLang } from "@shared/consts/languageMapping.ts";
import { NoteType } from "@shared/types/stabbur.ts";
// 7.5: one shared note-type list across all three note surfaces.
import { NOTE_TYPE_OPTIONS } from "@shared/consts/noteTypes.ts";
import { SmiaNotConfiguredError } from "@shared/types/smia.ts";
import languageCatalog from "@shared/consts/languageCatalog.json";
import {
  createTranslationsBlock,
  TranslationsBlockHandle,
  uniformRows,
} from "@shared/ui/translationsBlock/buildTranslationsBlock.ts";
import { TooltipTheme } from "@shared/types/settings.ts";
import { defaultTooltipTheme } from "@shared/consts/defaultValues.ts";
import { applyNoteSurfaceSizing, normalizeTooltipTheme } from "@shared/ui/surfaceSizing.ts";

import "@shared/ui/translationsBlock/translationsBlock.css";
import "@shared/ui/noteSurface/noteSurface.css";

const stabburClient = new StabburClient();
const smiaClient = new SmiaClient();

const TRANSLATE_DEBOUNCE_MS = 500;

function sourceLanguageName(code: string): string {
  const match = (languageCatalog as { sourceLanguages: { code: string; name: string }[] })
    .sourceLanguages.find((lang) => lang.code === code);
  return match?.name ?? code;
}

const QuickNotePage: FC = () => {
  const { get } = useStorage();
  const notifications = useNotifications();

  const [settings, setSettings] = useState<SettingsFormValues>(initialFormValues);
  const [text, setText] = useState("");
  const [context, setContext] = useState("");
  const [type, setType] = useState<NoteType>("word");
  const [saving, setSaving] = useState(false);
  const [textMissing, setTextMissing] = useState(false);

  const [theme, setTheme] = useState<TooltipTheme>(defaultTooltipTheme);

  const surfaceRef = useRef<HTMLDivElement>(null);
  const blockHostRef = useRef<HTMLDivElement>(null);
  const blockRef = useRef<TranslationsBlockHandle | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const translateAbortRef = useRef<AbortController | null>(null);
  const textRef = useRef(text);
  textRef.current = text;

  useEffect(() => {
    get<SettingsFormValues>("settings", "sync").then((stored) => {
      if (stored) setSettings(stored);
    });
  }, [get]);

  // D3: the note-surface sizing governs this surface AND the translations
  // block inside it — the block through the one `.ns-ref .tt` rule, so
  // nothing here has to know the block exists.
  useEffect(() => {
    get<unknown>("tooltipTheme", "sync").then((stored) => setTheme(normalizeTooltipTheme(stored)));
  }, [get]);

  useEffect(() => {
    if (surfaceRef.current) applyNoteSurfaceSizing(surfaceRef.current, theme);
  }, [theme]);

  // Reference-only (never saved) and machine-translation-only — out of this
  // change's Impact list, which scopes the two-kind matrix to the hover
  // tooltip. Memoised so a fallback-array literal (`["google"]`/`["en"]`)
  // doesn't recreate these every render and defeat the callbacks below.
  const mtProviders = useMemo(
    () => (settings.machineTranslation.providers.length ? settings.machineTranslation.providers : ["google"]),
    [settings.machineTranslation.providers],
  );
  const mtLanguages = useMemo(
    () => (settings.machineTranslation.targetLanguages.length ? settings.machineTranslation.targetLanguages : ["en"]),
    [settings.machineTranslation.targetLanguages],
  );

  const mountBlock = useCallback(() => {
    if (!blockHostRef.current) return;
    const handle = createTranslationsBlock({
      languages: mtLanguages,
      rows: uniformRows("machineTranslation", mtProviders, mtLanguages),
    });
    blockRef.current = handle;
    blockHostRef.current.replaceChildren(handle.root);
    if (!textRef.current.trim()) {
      handle.setWaiting("waiting for text");
    }
  }, [mtProviders, mtLanguages]);

  useEffect(() => {
    mountBlock();
  }, [mountBlock]);

  const runTranslate = useCallback(() => {
    translateAbortRef.current?.abort();
    if (!text.trim()) {
      mountBlock();
      return;
    }

    mountBlock();
    const block = blockRef.current;
    if (!block) return;

    const abortController = new AbortController();
    translateAbortRef.current = abortController;

    mtProviders.forEach((provider) => {
      mtLanguages.forEach((lang) => {
        smiaClient.translate({
          text: text.trim(),
          from: toSmiaLanguageCode(settings.sourceLanguageCode),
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
  }, [mountBlock, mtProviders, mtLanguages, settings.sourceLanguageCode, text]);

  // Auto-request on a debounce once there is text (D9) — never with an
  // empty field, and the translate control stays visible/enabled for an
  // immediate re-request.
  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (!text.trim()) {
      mountBlock();
      return;
    }
    debounceRef.current = setTimeout(runTranslate, TRANSLATE_DEBOUNCE_MS);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);

  const handleSave = useCallback(async () => {
    if (!text.trim()) {
      setTextMissing(true);
      return;
    }
    setTextMissing(false);
    setSaving(true);
    try {
      const trimmedContext = context.trim();
      await stabburClient.createNote({
        type,
        source_lang: toStabburSourceLang(toSmiaLanguageCode(settings.sourceLanguageCode)),
        text: text.trim(),
        // D4: never sent — the matrix above is reference-only.
        //
        // smia-api-realignment: `examples: string[]` is a RETIRED stabbur
        // field (stabbur-senses-model SM1/SM3) — the authoring API has
        // rejected it outright for a while, so this save already 400ed
        // whenever context text was given. `unsorted_examples` is the
        // current shape (`captures.py` folds a capture's own context_text
        // into it the same way); `nb` because this context field, like the
        // rest of this surface, is Norwegian-source-only today.
        unsorted_examples: trimmedContext ? [{ nb: trimmedContext }] : undefined,
      });
      notifications.show("Note saved", { severity: "success", autoHideDuration: 3000 });
      setText("");
      setContext("");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to save note";
      notifications.show(message, { severity: "error", autoHideDuration: 5000 });
      console.error(error);
    } finally {
      setSaving(false);
    }
  }, [context, notifications, settings.sourceLanguageCode, text, type]);

  const handleKeyDown = useCallback((event: React.KeyboardEvent) => {
    if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
      event.preventDefault();
      handleSave();
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      window.close();
    }
  }, [handleSave]);

  return (
    <Page title="Quick Note">
      <div className="ns" ref={surfaceRef} style={{ marginTop: 16 }}>
        <div className="ns-bar">
          <span className="ns-bar__name">hover-translate · note</span>
          <span className="ns-bar__rule" />
          <span className="ns-bar__lang">{sourceLanguageName(settings.sourceLanguageCode)}</span>
        </div>
        <div className="ns-body">
          <div className={`ns-field${textMissing ? " ns-field--error" : ""}`}>
            <label className="ns-label">Text</label>
            <textarea
              className="ns-textarea ns-textarea--text"
              value={text}
              onChange={(e) => { setText(e.target.value); setTextMissing(false); }}
              onKeyDown={handleKeyDown}
              autoFocus
              rows={2}
            />
            {textMissing && <div className="ns-errmsg">Text is required.</div>}
          </div>

          <div className="ns-field">
            <label className="ns-label">Context <span style={{ textTransform: "none", letterSpacing: "normal", fontWeight: 400 }}>(optional)</span></label>
            <textarea
              className="ns-textarea ns-textarea--context"
              value={context}
              onChange={(e) => setContext(e.target.value)}
              onKeyDown={handleKeyDown}
              rows={2}
            />
          </div>

          <div className="ns-field">
            <label className="ns-label">Type</label>
            <div className="ns-chips">
              {NOTE_TYPE_OPTIONS.map((option) => (
                <button
                  type="button"
                  key={option.value}
                  className="ns-chip"
                  aria-pressed={type === option.value}
                  onClick={() => setType(option.value)}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>

          <div className="ns-field">
            <label className="ns-label">Source language</label>
            <div className="ns-readonly">{sourceLanguageName(settings.sourceLanguageCode)} — change in Settings</div>
          </div>

          <div className="ns-ref">
            <div className="ns-ref__head">
              <span className="ns-ref__title">Translations (reference only, not saved)</span>
              <button type="button" className="ns-btn" onClick={runTranslate} disabled={!text.trim()}>
                Translate
              </button>
            </div>
            <div ref={blockHostRef} />
          </div>

          <div className="ns-actions">
            <button type="button" className="ns-btn ns-btn--primary" onClick={handleSave} disabled={saving}>
              Save note
            </button>
            <span className="ns-hint">Ctrl/Cmd+Enter to save · Esc to close</span>
          </div>

          <div className="ns-keys">
            <span><kbd>Ctrl</kbd>/<kbd>Cmd</kbd>+<kbd>Enter</kbd> save</span>
            <span><kbd>Enter</kbd> newline</span>
            <span><kbd>Esc</kbd> close</span>
          </div>
        </div>
      </div>
    </Page>
  );
};

export default QuickNotePage;
