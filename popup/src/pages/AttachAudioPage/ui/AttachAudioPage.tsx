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
import FiberManualRecordIcon from "@mui/icons-material/FiberManualRecord";
import { useNotifications } from "@toolpad/core";

import { StabburClient } from "@shared/services/StabburClient.ts";
import { StabburCapture, StabburNote } from "@shared/types/stabbur.ts";
import { RecordingHistoryEntry } from "@shared/types/recordingHistory.ts";

const stabburClient = new StabburClient();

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

const AttachAudioPage: FC = () => {
  const notifications = useNotifications();

  // --- Recording controls (item 4: do this from the popup, not just shortcuts) ---
  const [recording, setRecording] = useState(false);
  const [recordingTabTitle, setRecordingTabTitle] = useState<string | undefined>();
  const [toggling, setToggling] = useState(false);
  const [keeping, setKeeping] = useState(false);
  const [history, setHistory] = useState<RecordingHistoryEntry[]>([]);

  const refreshStatus = useCallback(() => {
    chrome.runtime.sendMessage({ action: "getTabRecordingStatus" }, (response: { recording: boolean; tabTitle?: string }) => {
      if (!response) return;
      setRecording(response.recording);
      setRecordingTabTitle(response.tabTitle);
    });
  }, []);

  const refreshHistory = useCallback(() => {
    chrome.runtime.sendMessage({ action: "getRecordingHistory" }, (response: RecordingHistoryEntry[]) => {
      if (response) setHistory(response);
    });
  }, []);

  useEffect(() => {
    refreshStatus();
    refreshHistory();
  }, [refreshStatus, refreshHistory]);

  const handleToggleRecording = useCallback(() => {
    setToggling(true);
    chrome.runtime.sendMessage({ action: "toggleTabRecording" }, (response: { success: boolean; recording: boolean; error?: string }) => {
      setToggling(false);
      if (!response?.success) {
        notifications.show(response?.error ?? "Failed to toggle recording", { severity: "error", autoHideDuration: 5000 });
      }
      refreshStatus();
    });
  }, [notifications, refreshStatus]);

  const handleKeepAudio = useCallback(() => {
    setKeeping(true);
    chrome.runtime.sendMessage({ action: "keepTabAudio" }, (response: { success: boolean; error?: string }) => {
      setKeeping(false);
      if (response?.success) {
        notifications.show("Audio kept", { severity: "success", autoHideDuration: 3000 });
      } else {
        notifications.show(response?.error ?? "Failed to keep audio", { severity: "error", autoHideDuration: 5000 });
      }
      refreshHistory();
    });
  }, [notifications, refreshHistory]);

  // --- Unattached-capture re-homing (rare case: see note below) ---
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
            {recording ? `Recording "${recordingTabTitle ?? "this tab"}"` : "Not recording"}
          </Typography>
        </Stack>
        <Stack direction="row" spacing={2}>
          <Button
            variant={recording ? "outlined" : "contained"}
            color={recording ? "error" : "primary"}
            onClick={handleToggleRecording}
            disabled={toggling}
          >
            {recording ? "Stop" : "Start recording"}
          </Button>
          <Button variant="contained" onClick={handleKeepAudio} disabled={!recording || keeping}>
            Keep last 30s
          </Button>
        </Stack>
        <Typography variant="caption" color="text.secondary">
          Starts recording the active tab's audio into a rolling 30s buffer. "Keep last 30s" uploads
          that buffer and sends it to stabbur as a capture. Switching tabs doesn't stop the recording —
          "Keep" only works while you're on the tab being recorded.
        </Typography>

        <Divider />
        <Typography variant="subtitle2">Recent recordings</Typography>
        {history.length === 0 && (
          <Typography color="text.secondary" variant="body2">Nothing kept yet.</Typography>
        )}
        <List dense>
          {history.map((entry) => (
            <ListItem key={entry.id} disableGutters>
              <ListItemText
                primary={
                  <Stack direction="row" spacing={1} alignItems="center">
                    <span>{entry.tabTitle || "Untitled tab"}</span>
                    <Chip size="small" label={entry.status} color={statusColor[entry.status]} />
                  </Stack>
                }
                secondary={
                  entry.status === "failed"
                    ? entry.errorMessage
                    : `${entry.durationMs ? Math.round(entry.durationMs / 1000) : "?"}s · ${new Date(entry.createdAt).toLocaleString()}`
                }
              />
            </ListItem>
          ))}
        </List>

        <Divider />
        <Typography variant="subtitle2">Re-home audio to a different note</Typography>
        <Alert severity="info">
          A kept recording is already attached to its own note automatically — this list is only for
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
