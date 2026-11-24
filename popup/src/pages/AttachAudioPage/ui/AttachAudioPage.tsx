import { FC, useCallback, useEffect, useState } from "react";
import { Page } from "@/shared/ui/Page/Page.tsx";
import Stack from "@mui/material/Stack";
import List from "@mui/material/List";
import ListItem from "@mui/material/ListItem";
import ListItemText from "@mui/material/ListItemText";
import Button from "@mui/material/Button";
import TextField from "@mui/material/TextField";
import Alert from "@mui/material/Alert";
import Typography from "@mui/material/Typography";
import Chip from "@mui/material/Chip";
import Collapse from "@mui/material/Collapse";
import Divider from "@mui/material/Divider";
import IconButton from "@mui/material/IconButton";
import DeleteIcon from "@mui/icons-material/Delete";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import FiberManualRecordIcon from "@mui/icons-material/FiberManualRecord";
import { useNotifications } from "@toolpad/core";

import { StabburClient } from "@shared/services/StabburClient.ts";
import { AudioOutboxService } from "@shared/services/audioOutboxService.ts";
import { RecordingHistoryService } from "@shared/services/recordingHistoryService.ts";
import { StabburCapture, StabburNote, NoteType } from "@shared/types/stabbur.ts";
import { AudioOutboxEntry } from "@shared/types/outbox.ts";
import { RecordingHistoryEntry } from "@shared/types/recordingHistory.ts";
import { trimAudioBlob } from "../lib/trimAudio.ts";
import { SliceSelector } from "./SliceSelector.tsx";

const NOTE_TYPE_CHIPS: { value: NoteType | "none"; label: string }[] = [
  { value: "none", label: "None" },
  { value: "word", label: "Word" },
  { value: "expression", label: "Expression" },
  { value: "listening", label: "Listening" },
  { value: "pronunciation", label: "Pronunciation" },
  { value: "grammar", label: "Grammar" },
];

const stabburClient = new StabburClient();
const audioOutboxService = new AudioOutboxService();
const recordingHistoryService = new RecordingHistoryService();

const describeSource = (capture: StabburCapture): string => {
  if (capture.source.youtube) return `YouTube: ${capture.source.youtube}`;
  if (capture.source.web) return capture.source.title || capture.source.web;
  return "Unknown source";
};

const statusColor: Record<RecordingHistoryEntry["status"], "success" | "warning" | "error"> = {
  sent: "success",
  queued: "warning",
  failed: "error",
};

interface LocalRecordingRowProps {
  entry: AudioOutboxEntry;
  onSent: () => void;
  onAssigned: () => void;
  onDiscarded: () => void;
}

const LocalRecordingRow: FC<LocalRecordingRowProps> = ({ entry, onSent, onAssigned, onDiscarded }) => {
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
  const [noteType, setNoteType] = useState<NoteType | "none">("none");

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
        type: noteType === "none" ? undefined : noteType,
        context_text: context || undefined,
        audio_blob: sha256,
        audio_sel_ms: [0, sliceDurationMs],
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

  return (
    <Stack spacing={1} sx={{ paddingY: 1, borderBottom: 1, borderColor: "divider" }}>
      <Stack direction="row" justifyContent="space-between" alignItems="center">
        <Typography variant="body2">
          {entry.tabTitle || "Untitled tab"} · {Math.round(entry.durationMs / 1000)}s · {new Date(entry.createdAt).toLocaleTimeString()}
        </Typography>
        <IconButton size="small" onClick={handleDiscard} title="Discard">
          <DeleteIcon fontSize="small" />
        </IconButton>
      </Stack>
      <audio controls src={audioUrl} style={{ width: "100%", height: 32 }} />

      <SliceSelector audio={entry.audio} durationMs={entry.durationMs} onChange={onSliceChange} />

      <Stack spacing={1}>
        <Typography variant="caption" color="text.secondary">
          Optional — text, type, context. Sending blank still creates a note titled "(audio capture)".
        </Typography>
        <TextField
          size="small"
          label="Text (optional)"
          value={noteText}
          onChange={(e) => setNoteText(e.target.value)}
        />
        <TextField
          size="small"
          label="Context (optional)"
          value={noteContext}
          onChange={(e) => setNoteContext(e.target.value)}
        />
        <Stack direction="row" spacing={0.5} flexWrap="wrap">
          {NOTE_TYPE_CHIPS.map((option) => (
            <Chip
              key={option.value}
              size="small"
              label={option.label}
              color={noteType === option.value ? "primary" : "default"}
              onClick={() => setNoteType(option.value)}
            />
          ))}
        </Stack>
      </Stack>

      <Stack direction="row" spacing={2}>
        <Button size="small" variant="contained" onClick={handleSend} disabled={sending}>
          Send to stabbur
        </Button>
        <Button size="small" variant="outlined" onClick={openPicker} disabled={assigning}>
          Assign to note…
        </Button>
      </Stack>
      <Collapse in={picking}>
        <Stack spacing={1} sx={{ paddingLeft: 2, paddingBottom: 1 }}>
          <TextField
            size="small"
            label="Search draft notes"
            value={noteQuery}
            onChange={(e) => handleSearch(e.target.value)}
          />
          <List dense>
            {notes.map((note) => (
              <ListItem
                key={note.id}
                secondaryAction={
                  <Button size="small" disabled={assigning} onClick={() => handleAssign(note.id)}>
                    Assign
                  </Button>
                }
              >
                <ListItemText primary={note.text} secondary={note.type} />
              </ListItem>
            ))}
          </List>
        </Stack>
      </Collapse>
    </Stack>
  );
};

const AttachAudioPage: FC = () => {
  const notifications = useNotifications();

  const [recording, setRecording] = useState(false);
  const [recordingTabTitle, setRecordingTabTitle] = useState<string | undefined>();
  const [toggling, setToggling] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [localRecordings, setLocalRecordings] = useState<AudioOutboxEntry[]>([]);
  const [history, setHistory] = useState<RecordingHistoryEntry[]>([]);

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
    const entries = await audioOutboxService.getAll();
    setLocalRecordings(entries.sort((a, b) => b.createdAt - a.createdAt));
  }, []);

  const refreshHistory = useCallback(async () => {
    setHistory(await recordingHistoryService.getAll());
  }, []);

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
      <Stack spacing={2} sx={{ marginTop: 2 }}>
        <Typography variant="subtitle2">Recording</Typography>
        <Stack direction="row" spacing={1} alignItems="center">
          {recording && <FiberManualRecordIcon color="error" fontSize="small" />}
          <Typography variant="body2" color={recording ? "error" : "text.secondary"}>
            {recording
              ? `Recording "${recordingTabTitle ?? "this tab"}" — ${Math.floor(elapsedMs / 1000)}s`
              : "Not recording"}
          </Typography>
        </Stack>
        <Button
          variant={recording ? "outlined" : "contained"}
          color={recording ? "error" : "primary"}
          onClick={handleToggleRecording}
          disabled={toggling}
        >
          {recording ? "Stop recording" : "Start recording"}
        </Button>
        <Typography variant="caption" color="text.secondary">
          Records the active tab's audio for as long as you like. Stopping saves it locally — nothing
          is sent anywhere until you choose to, below.
        </Typography>

        <Divider />
        <Typography variant="subtitle2">Local recordings — not sent yet</Typography>
        {localRecordings.length === 0 && (
          <Typography color="text.secondary" variant="body2">Nothing recorded yet.</Typography>
        )}
        <Stack>
          {localRecordings.map((entry) => (
            <LocalRecordingRow
              key={entry.id}
              entry={entry}
              onSent={refreshLocalRecordings}
              onAssigned={refreshLocalRecordings}
              onDiscarded={refreshLocalRecordings}
            />
          ))}
        </Stack>

        <Divider />
        <Typography variant="subtitle2">Sent</Typography>
        {history.length === 0 && (
          <Typography color="text.secondary" variant="body2">Nothing sent yet.</Typography>
        )}
        <List dense>
          {history.map((entry) => (
            <ListItem key={entry.id} disableGutters sx={{ display: "block" }}>
              <ListItemText
                primary={
                  <Stack direction="row" spacing={1} alignItems="center">
                    <span>{entry.tabTitle || "Untitled tab"}</span>
                    <Chip size="small" label={entry.action === "assigned" ? "assigned to note" : "captured"} />
                    <Chip size="small" label={entry.status} color={statusColor[entry.status]} />
                  </Stack>
                }
                secondary={
                  entry.status === "failed"
                    ? entry.errorMessage
                    : `${entry.durationMs ? Math.round(entry.durationMs / 1000) : "?"}s · ${new Date(entry.createdAt).toLocaleString()}`
                }
              />
              {entry.sha256 && (
                <Stack direction="row" spacing={0.5} alignItems="center" sx={{ marginTop: 0.5 }}>
                  <Typography
                    variant="caption"
                    color="text.secondary"
                    sx={{ fontFamily: "monospace", wordBreak: "break-all" }}
                  >
                    sha256: {entry.sha256}
                  </Typography>
                  <IconButton
                    size="small"
                    title="Copy hash"
                    onClick={() => navigator.clipboard.writeText(entry.sha256!)}
                  >
                    <ContentCopyIcon sx={{ fontSize: 14 }} />
                  </IconButton>
                </Stack>
              )}
            </ListItem>
          ))}
        </List>

        <Divider />
        <Typography variant="subtitle2">Re-home audio to a different note</Typography>
        <Alert severity="info">
          A sent recording is already attached to its own note automatically — this list is only for
          the rare case where that note's audio was cleared or reassigned and the recording needs a
          new home.
        </Alert>
        {!loadingCaptures && captures.length === 0 && (
          <Typography color="text.secondary" variant="body2">Nothing needs re-homing.</Typography>
        )}
        <List>
          {captures.map((capture) => (
            <Stack key={capture.id}>
              <ListItem
                secondaryAction={
                  <Button size="small" onClick={() => openPicker(capture.id)}>
                    Attach…
                  </Button>
                }
              >
                <ListItemText
                  primary={describeSource(capture)}
                  secondary={new Date(capture.created_at).toLocaleString()}
                />
              </ListItem>
              <Collapse in={pickingFor === capture.id}>
                <Stack spacing={1} sx={{ paddingLeft: 2, paddingBottom: 2 }}>
                  <TextField
                    size="small"
                    label="Search draft notes"
                    value={noteQuery}
                    onChange={(e) => handleSearch(e.target.value)}
                  />
                  <List dense>
                    {notes.map((note) => (
                      <ListItem
                        key={note.id}
                        secondaryAction={
                          <Button size="small" disabled={attaching} onClick={() => handleAttach(note.id)}>
                            Attach
                          </Button>
                        }
                      >
                        <ListItemText primary={note.text} secondary={note.type} />
                      </ListItem>
                    ))}
                  </List>
                </Stack>
              </Collapse>
            </Stack>
          ))}
        </List>
      </Stack>
    </Page>
  );
};

export default AttachAudioPage;
