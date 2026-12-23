import { FC, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Page } from "@/shared/ui/Page/Page.tsx";
import { useNotifications } from "@toolpad/core";

import { useStorage } from "@/shared/lib/hooks/useStorage.ts";
import { SettingsFormValues } from "@/pages/SettingsPage/model/types/schema.ts";
import { initialFormValues } from "@/pages/SettingsPage/model/consts/initialValues.ts";
import { StabburClient } from "@shared/services/StabburClient.ts";
import { SmiaClient } from "@shared/translators/SmiaClient.ts";
import { AudioOutboxService } from "@shared/services/audioOutboxService.ts";
import { OutboxService } from "@shared/services/outboxService.ts";
import { RecordingHistoryService } from "@shared/services/recordingHistoryService.ts";
import { StabburCapture, StabburNote } from "@shared/types/stabbur.ts";
import { AudioOutboxEntry } from "@shared/types/outbox.ts";
import { RecordingHistoryEntry } from "@shared/types/recordingHistory.ts";
import { SmiaNotConfiguredError } from "@shared/types/smia.ts";
import { toSmiaLanguageCode } from "@shared/consts/languageMapping.ts";
import {
  createTranslationsBlock,
  TranslationsBlockHandle,
  uniformRows,
} from "@shared/ui/translationsBlock/buildTranslationsBlock.ts";
import { TooltipTheme } from "@shared/types/settings.ts";
import { defaultTooltipTheme, normalizeSettings } from "@shared/consts/defaultValues.ts";
import { applyNoteSurfaceSizing, normalizeTooltipTheme } from "@shared/ui/surfaceSizing.ts";
// 7.5: the one shared note-type list. `none` is this surface only —
// choosing it omits the `type` key so stabbur defaults to `word`.
import {
  NOTE_TYPE_NONE,
  NOTE_TYPE_OPTIONS_WITH_NONE as NOTE_TYPE_CHIPS,
  NoteTypeChoice,
} from "@shared/consts/noteTypes.ts";
import languageCatalog from "@shared/consts/languageCatalog.json";
import { trimAudioBlob } from "../lib/trimAudio.ts";
import { SliceSelector } from "./SliceSelector.tsx";

import "@shared/ui/translationsBlock/translationsBlock.css";
import "@shared/ui/noteSurface/noteSurface.css";
import "./audioSurface.css";

const stabburClient = new StabburClient();
const smiaClient = new SmiaClient();
const audioOutboxService = new AudioOutboxService();
const outboxService = new OutboxService();
const recordingHistoryService = new RecordingHistoryService();

const TRANSLATE_DEBOUNCE_MS = 500;

const describeSource = (capture: StabburCapture): string => {
  if (capture.source.youtube) return `YouTube: ${capture.source.youtube}`;
  if (capture.source.web) return capture.source.title || capture.source.web;
  return "Unknown source";
};

function sourceLanguageName(code: string): string {
  const match = (languageCatalog as { sourceLanguages: { code: string; name: string }[] })
    .sourceLanguages.find((lang) => lang.code === code);
  return match?.name ?? code;
}

const statusPip: Record<RecordingHistoryEntry["status"], string> = {
  sent: "is-ok",
  queued: "is-warn",
  failed: "is-err",
};

const statusMark: Record<RecordingHistoryEntry["status"], string> = {
  sent: "",
  queued: "is-warn",
  failed: "is-err",
};

const IconTrash: FC = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <path d="M4 7h16M9 7V5h6v2M7 7l1 13h8l1-13" />
  </svg>
);

const IconChevron: FC = () => (
  <svg className="aud-chev" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
    <path d="m7 10 5 5 5-5" />
  </svg>
);

const IconCopy: FC = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <rect x="9" y="9" width="11" height="11" rx="2" />
    <path d="M5 15V5h10" />
  </svg>
);

const IconCheck: FC = () => (
  <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M20 6 9 17l-5-5" />
  </svg>
);

const IconCross: FC = () => (
  <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M18 6 6 18M6 6l12 12" />
  </svg>
);

const IconDash: FC = () => (
  <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M5 12h14" />
  </svg>
);

// The glyph carries the status, not only the circle's colour: a check means
// sent, a cross means failed, a dash means still queued. A failed send must
// never render a check mark.
const StatusMark: FC<{ status: RecordingHistoryEntry["status"] }> = ({ status }) => {
  if (status === "failed") return <IconCross />;
  if (status === "queued") return <IconDash />;
  return <IconCheck />;
};

// ── the optional note form ───────────────────────────────────────────
// 7.1/7.3: the third note-authoring surface. Same `.ns` shell, same mono
// micro-labels, same `ns-chip` types and same keycap footer as Quick Note and
// the inline capture popup — and, new here, the same translations block.
// Mounted only while its row is expanded, which is also what scopes the
// translate requests to the recording actually being sent.
interface AudioNoteFormProps {
  settings: SettingsFormValues;
  theme: TooltipTheme;
  text: string;
  context: string;
  type: NoteTypeChoice;
  onText: (value: string) => void;
  onContext: (value: string) => void;
  onType: (value: NoteTypeChoice) => void;
  onSubmit: () => void;
}

const AudioNoteForm: FC<AudioNoteFormProps> = ({
  settings, theme, text, context, type, onText, onContext, onType, onSubmit,
}) => {
  const surfaceRef = useRef<HTMLDivElement>(null);
  const blockHostRef = useRef<HTMLDivElement>(null);
  const blockRef = useRef<TranslationsBlockHandle | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const translateAbortRef = useRef<AbortController | null>(null);
  const textRef = useRef(text);
  textRef.current = text;

  // 3.4 / D3 / S11: the note-surface sizing governs this surface AND the
  // translations block inside it — the block through the single `.ns-ref .tt`
  // rule in noteSurface.css, so nothing here has to know the block exists.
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

  // Same debounce as the other two surfaces — never requested with an empty
  // field, and the Translate control stays available for a re-request.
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

  useEffect(() => () => translateAbortRef.current?.abort(), []);

  const handleKeyDown = useCallback((event: React.KeyboardEvent) => {
    if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
      event.preventDefault();
      onSubmit();
    }
  }, [onSubmit]);

  const filled = Boolean(text.trim() || context.trim() || type !== NOTE_TYPE_NONE);

  return (
    <div className={`ns aud-form${filled ? " is-filled" : ""}`} ref={surfaceRef}>
      <div className="ns-bar">
        <span className="ns-bar__name">hover-translate · audio note</span>
        <span className="ns-bar__rule" />
        <span className="ns-bar__lang">{sourceLanguageName(settings.sourceLanguageCode)}</span>
      </div>
      <div className="ns-body">
        <div className="ns-field">
          <label className="ns-label">
            Text <span style={{ textTransform: "none", letterSpacing: "normal", fontWeight: 400 }}>(optional)</span>
          </label>
          <textarea
            className="ns-textarea ns-textarea--text"
            value={text}
            placeholder="leave blank → titled “(audio capture)”"
            onChange={(e) => onText(e.target.value)}
            onKeyDown={handleKeyDown}
            rows={2}
          />
        </div>

        <div className="ns-field">
          <label className="ns-label">
            Context <span style={{ textTransform: "none", letterSpacing: "normal", fontWeight: 400 }}>(optional)</span>
          </label>
          <textarea
            className="ns-textarea ns-textarea--context"
            value={context}
            onChange={(e) => onContext(e.target.value)}
            onKeyDown={handleKeyDown}
            rows={2}
          />
        </div>

        <div className="ns-field">
          <label className="ns-label">Type</label>
          <div className="ns-chips">
            {NOTE_TYPE_CHIPS.map((option) => (
              <button
                type="button"
                key={option.value}
                className="ns-chip"
                aria-pressed={type === option.value}
                onClick={() => onType(option.value)}
              >
                {option.label}
              </button>
            ))}
          </div>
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

        <div className="ns-keys">
          <span><kbd>Ctrl</kbd>/<kbd>Cmd</kbd>+<kbd>Enter</kbd> send</span>
          <span><kbd>Enter</kbd> newline</span>
          <span>blank is fine — the audio is the point</span>
        </div>
      </div>
    </div>
  );
};

// ── one local recording ──────────────────────────────────────────────
interface LocalRecordingRowProps {
  entry: AudioOutboxEntry;
  settings: SettingsFormValues;
  theme: TooltipTheme;
  expanded: boolean;
  onToggle: () => void;
  onSent: () => void;
  onAssigned: () => void;
  onDiscarded: () => void;
}

const LocalRecordingRow: FC<LocalRecordingRowProps> = ({
  entry, settings, theme, expanded, onToggle, onSent, onAssigned, onDiscarded,
}) => {
  const notifications = useNotifications();
  const [audioUrl] = useState(() => URL.createObjectURL(entry.audio));
  const [sending, setSending] = useState(false);
  const [picking, setPicking] = useState(false);
  const [noteQuery, setNoteQuery] = useState("");
  const [notes, setNotes] = useState<StabburNote[]>([]);
  const [assigning, setAssigning] = useState(false);

  const [sliceStartMs, setSliceStartMs] = useState(0);
  const [sliceEndMs, setSliceEndMs] = useState(entry.durationMs);
  const onSliceChange = useCallback((startMs: number, endMs: number) => {
    setSliceStartMs(startMs);
    setSliceEndMs(endMs);
  }, []);

  const [noteText, setNoteText] = useState("");
  const [noteContext, setNoteContext] = useState("");
  const [noteType, setNoteType] = useState<NoteTypeChoice>(NOTE_TYPE_NONE);

  useEffect(() => {
    return () => URL.revokeObjectURL(audioUrl);
  }, [audioUrl]);

  const handleSend = useCallback(async () => {
    setSending(true);
    try {
      const sliceDurationMs = sliceEndMs - sliceStartMs;
      // D7: trimmed irreversibly here — only the selected bytes are
      // uploaded; the untrimmed recording in IndexedDB is untouched until
      // this whole send succeeds (A22).
      const trimmed = await trimAudioBlob(entry.audio, sliceStartMs, sliceEndMs);
      const { sha256 } = await stabburClient.uploadBlob(trimmed);
      const text = noteText.trim();
      const context = noteContext.trim();
      const { note } = await stabburClient.createCapture({
        id: entry.id,
        selected_text: text || "(audio capture)",
        source: { web: entry.tabUrl, title: entry.tabTitle },
        // `none` is a sentinel, never a literal: the key is omitted so
        // stabbur's own default-to-`word` applies.
        type: noteType === NOTE_TYPE_NONE ? undefined : noteType,
        context_text: context || undefined,
        audio_blob: sha256,
        audio_sel_ms: [0, sliceDurationMs],
        // D6: the translations above are reference-only and never sent.
      });
      await recordingHistoryService.add({
        id: entry.id,
        createdAt: entry.createdAt,
        durationMs: sliceDurationMs,
        tabTitle: entry.tabTitle,
        tabUrl: entry.tabUrl,
        status: "sent",
        action: "captured",
        sha256,
        noteId: note?.id,
      });
      await audioOutboxService.remove(entry.id);
      notifications.show("Sent to stabbur", { severity: "success", autoHideDuration: 3000 });
      onSent();
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to send";
      notifications.show(message, { severity: "error", autoHideDuration: 5000 });
    } finally {
      setSending(false);
    }
  }, [entry, noteContext, noteText, noteType, notifications, onSent, sliceEndMs, sliceStartMs]);

  const openPicker = useCallback(async () => {
    setPicking(true);
    setNoteQuery("");
    try {
      const draftNotes = await stabburClient.listAuthoringNotes({ status: "draft" });
      setNotes(draftNotes);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to load notes";
      notifications.show(message, { severity: "error", autoHideDuration: 5000 });
    }
  }, [notifications]);

  const handleSearch = useCallback(async (query: string) => {
    setNoteQuery(query);
    try {
      const draftNotes = await stabburClient.listAuthoringNotes({ status: "draft", q: query || undefined });
      setNotes(draftNotes);
    } catch {
      /* keep previous list on search failure */
    }
  }, []);

  const handleAssign = useCallback(async (noteId: string) => {
    setAssigning(true);
    try {
      const { sha256 } = await stabburClient.uploadBlob(entry.audio);
      await stabburClient.patchNote(noteId, {
        audio_blob: sha256,
        audio_sel_ms: [0, entry.durationMs],
      });
      await recordingHistoryService.add({
        id: entry.id,
        createdAt: entry.createdAt,
        durationMs: entry.durationMs,
        tabTitle: entry.tabTitle,
        tabUrl: entry.tabUrl,
        status: "sent",
        action: "assigned",
        sha256,
        noteId,
      });
      await audioOutboxService.remove(entry.id);
      notifications.show("Assigned to note", { severity: "success", autoHideDuration: 3000 });
      setPicking(false);
      onAssigned();
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to assign";
      notifications.show(message, { severity: "error", autoHideDuration: 5000 });
    } finally {
      setAssigning(false);
    }
  }, [entry, notifications, onAssigned]);

  const handleDiscard = useCallback(async () => {
    await audioOutboxService.remove(entry.id);
    onDiscarded();
  }, [entry.id, onDiscarded]);

  const sliceSeconds = ((sliceEndMs - sliceStartMs) / 1000).toFixed(1);
  const resultTitle = noteText.trim() || "(audio capture)";
  // The mockup's narrow-width treatment: the trim fact is restated as the
  // send button's own helper line, so the decision point carries it even
  // though the amber warning lives up in the slice selector.
  const discardedMs = entry.durationMs - (sliceEndMs - sliceStartMs);
  const discarded = discardedMs > 100 ? (discardedMs / 1000).toFixed(1) : null;

  return (
    <div className={`aud-rec${expanded ? " is-open" : ""}`}>
      <div className="aud-rec__head">
        <button
          type="button"
          className="aud-rec__ttl"
          onClick={onToggle}
          aria-expanded={expanded}
        >
          <b>{entry.tabTitle || "Untitled tab"}</b>
          <i>
            {(entry.durationMs / 1000).toFixed(1)}s · {new Date(entry.createdAt).toLocaleTimeString()}
          </i>
        </button>
        <button type="button" className="aud-iconbtn" onClick={handleDiscard} title="Discard" aria-label="Discard">
          <IconTrash />
        </button>
        <button
          type="button"
          className="aud-iconbtn"
          onClick={onToggle}
          title={expanded ? "Collapse" : "Expand"}
          aria-label={expanded ? "Collapse" : "Expand"}
        >
          <IconChevron />
        </button>
      </div>

      {expanded && (
        <div className="aud-rec__body">
          <audio controls src={audioUrl} className="aud-player" />

          <SliceSelector audio={entry.audio} durationMs={entry.durationMs} onChange={onSliceChange} />

          <AudioNoteForm
            settings={settings}
            theme={theme}
            text={noteText}
            context={noteContext}
            type={noteType}
            onText={setNoteText}
            onContext={setNoteContext}
            onType={setNoteType}
            onSubmit={handleSend}
          />

          <div className="aud-sendbar">
            <button type="button" className="ns-btn ns-btn--primary" onClick={handleSend} disabled={sending}>
              {sending ? "Sending…" : `Send ${sliceSeconds}s as “${resultTitle}”`}
            </button>
            <button type="button" className="ns-btn" onClick={openPicker} disabled={assigning}>
              Assign to note…
            </button>
            {discarded && <span className="ns-hint">{discarded}s discarded</span>}
          </div>

          {picking && (
            <div className="aud-picker">
              <div className="ns-field">
                <label className="ns-label">Search draft notes</label>
                <input
                  className="ns-input"
                  value={noteQuery}
                  onChange={(e) => handleSearch(e.target.value)}
                />
              </div>
              {notes.length === 0 && <div className="aud-empty">No draft notes found.</div>}
              {notes.map((note) => (
                <div className="aud-pick" key={note.id}>
                  <span className="aud-pick__body">
                    <b>{note.text}</b>
                    <span>{note.type}</span>
                  </span>
                  <button
                    type="button"
                    className="ns-btn"
                    disabled={assigning}
                    onClick={() => handleAssign(note.id)}
                  >
                    Assign
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

// ── the page ─────────────────────────────────────────────────────────
const AttachAudioPage: FC = () => {
  const notifications = useNotifications();
  const { get } = useStorage();

  const [settings, setSettings] = useState<SettingsFormValues>(initialFormValues);
  const [theme, setTheme] = useState<TooltipTheme>(defaultTooltipTheme);

  const [recording, setRecording] = useState(false);
  const [recordingTabTitle, setRecordingTabTitle] = useState<string | undefined>();
  const [toggling, setToggling] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [localRecordings, setLocalRecordings] = useState<AudioOutboxEntry[]>([]);
  const [history, setHistory] = useState<RecordingHistoryEntry[]>([]);
  // One row expanded at a time (mockup Piece 2, state 8) — which also means
  // one decoded waveform and one translate fan-out at a time.
  const [expandedId, setExpandedId] = useState<string | null>(null);

  useEffect(() => {
    get<unknown>("settings", "sync").then((stored) => setSettings(normalizeSettings(stored)));
    get<unknown>("tooltipTheme", "sync").then((stored) => setTheme(normalizeTooltipTheme(stored)));
  }, [get]);

  const refreshStatus = useCallback(() => {
    chrome.runtime.sendMessage({ action: "getTabRecordingStatus" }, (response: { recording: boolean; tabTitle?: string; elapsedMs?: number }) => {
      if (!response) return;
      setRecording(response.recording);
      setRecordingTabTitle(response.tabTitle);
      setElapsedMs(response.elapsedMs ?? 0);
    });
  }, []);

  // Live ticking timer while recording — directly answers "is this
  // actually running, and for how long" without having to guess.
  useEffect(() => {
    if (!recording) return;
    const interval = setInterval(refreshStatus, 1000);
    return () => clearInterval(interval);
  }, [recording, refreshStatus]);

  const refreshLocalRecordings = useCallback(async () => {
    // A clip that belongs to a queued capture is delivered with it.
    const claimed = await outboxService.getClaimedAudioIds();
    const entries = (await audioOutboxService.getAll()).filter((e) => !claimed.has(e.id));
    setLocalRecordings(entries.sort((a, b) => b.createdAt - a.createdAt));
  }, []);

  const refreshHistory = useCallback(async () => {
    setHistory(await recordingHistoryService.getAll());
  }, []);

  const afterRowLeft = useCallback(() => {
    setExpandedId(null);
    refreshLocalRecordings();
    refreshHistory();
  }, [refreshLocalRecordings, refreshHistory]);

  useEffect(() => {
    refreshStatus();
    refreshLocalRecordings();
    refreshHistory();
  }, [refreshStatus, refreshLocalRecordings, refreshHistory]);

  const handleToggleRecording = useCallback(() => {
    setToggling(true);
    chrome.runtime.sendMessage({ action: "toggleTabRecording" }, (response: { success: boolean; recording: boolean; error?: string }) => {
      setToggling(false);
      if (!response?.success) {
        notifications.show(response?.error ?? "Failed to toggle recording", { severity: "error", autoHideDuration: 5000 });
      }
      refreshStatus();
      if (!response?.recording) {
        // A stop just finished — the IndexedDB write already completed
        // before this response arrived (offscreen awaits it before
        // replying), so no delay is needed here.
        refreshLocalRecordings();
      }
    });
  }, [notifications, refreshStatus, refreshLocalRecordings]);

  // --- Unattached-capture re-homing (rare case — see note below) ---
  const [captures, setCaptures] = useState<StabburCapture[]>([]);
  const [loadingCaptures, setLoadingCaptures] = useState(false);
  const [pickingFor, setPickingFor] = useState<string | null>(null);
  const [noteQuery, setNoteQuery] = useState("");
  const [notes, setNotes] = useState<StabburNote[]>([]);
  const [attaching, setAttaching] = useState(false);

  const loadCaptures = useCallback(async () => {
    setLoadingCaptures(true);
    try {
      const unattached = await stabburClient.listUnattachedCaptures();
      setCaptures(unattached);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to load unattached captures";
      notifications.show(message, { severity: "error", autoHideDuration: 5000 });
    } finally {
      setLoadingCaptures(false);
    }
  }, [notifications]);

  useEffect(() => {
    loadCaptures();
  }, [loadCaptures]);

  const openPicker = useCallback(async (captureId: string) => {
    setPickingFor(captureId);
    setNoteQuery("");
    try {
      const draftNotes = await stabburClient.listAuthoringNotes({ status: "draft" });
      setNotes(draftNotes);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to load notes";
      notifications.show(message, { severity: "error", autoHideDuration: 5000 });
    }
  }, [notifications]);

  const handleSearch = useCallback(async (query: string) => {
    setNoteQuery(query);
    try {
      const draftNotes = await stabburClient.listAuthoringNotes({ status: "draft", q: query || undefined });
      setNotes(draftNotes);
    } catch {
      /* keep previous list on search failure */
    }
  }, []);

  const handleAttach = useCallback(async (noteId: string) => {
    const capture = captures.find((c) => c.id === pickingFor);
    if (!capture) return;

    setAttaching(true);
    try {
      await stabburClient.patchNote(noteId, {
        audio_blob: capture.audio_blob,
        audio_sel_ms: capture.audio_sel_ms,
      });
      notifications.show("Audio attached", { severity: "success", autoHideDuration: 3000 });
      setPickingFor(null);
      await loadCaptures();
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to attach audio";
      notifications.show(message, { severity: "error", autoHideDuration: 5000 });
    } finally {
      setAttaching(false);
    }
  }, [captures, loadCaptures, notifications, pickingFor]);

  return (
    <Page title="Audio">
      {/* The page root is an `.ns`, so every structure below draws on the note
          surface's token set (7.1/7.4). The optional note form inside each
          expanded row is a nested, separately sized `.ns`. */}
      <div className="ns aud-page">
        <div className="aud-sect"><span className="ns-label" style={{ marginBottom: 0 }}>Recording</span></div>
        <div className={`aud-status${recording ? " is-live" : ""}`}>
          {recording && <span className="aud-dot" aria-hidden="true" />}
          <span className="aud-status__txt">
            {recording
              ? `Recording “${recordingTabTitle ?? "this tab"}”`
              : "Not recording"}
          </span>
          {recording && <span className="aud-clock">{Math.floor(elapsedMs / 1000)}s</span>}
        </div>
        <div className="aud-sendbar">
          <button
            type="button"
            className={`ns-btn${recording ? "" : " ns-btn--primary"}`}
            onClick={handleToggleRecording}
            disabled={toggling}
          >
            {recording ? "Stop recording" : "Start recording"}
          </button>
          <span className="ns-hint">
            Records the active tab for as long as you like — nothing is sent until you choose to.
          </span>
        </div>

        <hr className="aud-rule" />
        <div className="aud-sect">
          <span className="ns-label" style={{ marginBottom: 0 }}>Local recordings — not sent yet</span>
          {localRecordings.length > 1 && <span className="aud-badge-n">{localRecordings.length}</span>}
        </div>
        {localRecordings.length === 0 && <div className="aud-empty">Nothing recorded yet.</div>}
        {localRecordings.map((entry) => (
          <LocalRecordingRow
            key={entry.id}
            entry={entry}
            settings={settings}
            theme={theme}
            expanded={expandedId === entry.id}
            onToggle={() => setExpandedId(expandedId === entry.id ? null : entry.id)}
            onSent={afterRowLeft}
            onAssigned={afterRowLeft}
            onDiscarded={afterRowLeft}
          />
        ))}
        {localRecordings.length > 1 && (
          <div className="aud-empty">
            Only one row expands at a time — expanding another collapses this one.
          </div>
        )}

        <hr className="aud-rule" />
        <div className="aud-sect"><span className="ns-label" style={{ marginBottom: 0 }}>Sent</span></div>
        {history.length === 0 && <div className="aud-empty">Nothing sent yet.</div>}
        {history.map((entry) => (
          <div className="aud-sent" key={entry.id}>
            <span className={`aud-sent__mark ${statusMark[entry.status]}`}>
              <StatusMark status={entry.status} />
            </span>
            <span className="aud-sent__body">
              <b>{entry.tabTitle || "Untitled tab"}</b>
              <span className="aud-sub">
                {entry.status === "failed"
                  ? entry.errorMessage
                  : `${entry.durationMs ? (entry.durationMs / 1000).toFixed(1) : "?"}s · ${new Date(entry.createdAt).toLocaleString()}`}
              </span>
              <span className="aud-pips">
                <span className={`aud-pip ${statusPip[entry.status]}`}>{entry.status}</span>
                <span className="aud-pip">
                  {entry.action === "assigned" ? "assigned to note" : "captured"}
                </span>
              </span>
              {entry.sha256 && (
                <span className="aud-hashrow">
                  <span className="aud-mono">sha256: {entry.sha256}</span>
                  <button
                    type="button"
                    className="aud-iconbtn"
                    title="Copy hash"
                    aria-label="Copy hash"
                    onClick={() => navigator.clipboard.writeText(entry.sha256!)}
                  >
                    <IconCopy />
                  </button>
                </span>
              )}
            </span>
          </div>
        ))}

        <hr className="aud-rule" />
        <div className="aud-sect">
          <span className="ns-label" style={{ marginBottom: 0 }}>Re-home audio to a different note</span>
        </div>
        <div className="aud-info">
          A sent recording is already attached to its own note automatically — this list is only for
          the rare case where that note's audio was cleared or reassigned and the recording needs a
          new home.
        </div>
        {!loadingCaptures && captures.length === 0 && (
          <div className="aud-empty">Nothing needs re-homing.</div>
        )}
        {captures.map((capture) => (
          <div key={capture.id}>
            <div className="aud-pick">
              <span className="aud-pick__body">
                <b>{describeSource(capture)}</b>
                <span>{new Date(capture.created_at).toLocaleString()}</span>
              </span>
              <button type="button" className="ns-btn" onClick={() => openPicker(capture.id)}>
                Attach…
              </button>
            </div>
            {pickingFor === capture.id && (
              <div className="aud-picker">
                <div className="ns-field">
                  <label className="ns-label">Search draft notes</label>
                  <input
                    className="ns-input"
                    value={noteQuery}
                    onChange={(e) => handleSearch(e.target.value)}
                  />
                </div>
                {notes.length === 0 && <div className="aud-empty">No draft notes found.</div>}
                {notes.map((note) => (
                  <div className="aud-pick" key={note.id}>
                    <span className="aud-pick__body">
                      <b>{note.text}</b>
                      <span>{note.type}</span>
                    </span>
                    <button
                      type="button"
                      className="ns-btn"
                      disabled={attaching}
                      onClick={() => handleAttach(note.id)}
                    >
                      Attach
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    </Page>
  );
};

export default AttachAudioPage;
