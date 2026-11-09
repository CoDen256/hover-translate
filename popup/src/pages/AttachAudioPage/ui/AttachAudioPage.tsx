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
import Collapse from "@mui/material/Collapse";
import { useNotifications } from "@toolpad/core";

import { StabburClient } from "@shared/services/StabburClient.ts";
import { StabburCapture, StabburNote } from "@shared/types/stabbur.ts";

const stabburClient = new StabburClient();

const describeSource = (capture: StabburCapture): string => {
  if (capture.source.youtube) return `YouTube: ${capture.source.youtube}`;
  if (capture.source.web) return capture.source.title || capture.source.web;
  return "Unknown source";
};

const AttachAudioPage: FC = () => {
  const notifications = useNotifications();

  const [captures, setCaptures] = useState<StabburCapture[]>([]);
  const [loading, setLoading] = useState(false);
  const [pickingFor, setPickingFor] = useState<string | null>(null);
  const [noteQuery, setNoteQuery] = useState("");
  const [notes, setNotes] = useState<StabburNote[]>([]);
  const [attaching, setAttaching] = useState(false);

  const loadCaptures = useCallback(async () => {
    setLoading(true);
    try {
      const unattached = await stabburClient.listUnattachedCaptures();
      setCaptures(unattached);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to load unattached captures";
      notifications.show(message, { severity: "error", autoHideDuration: 5000 });
    } finally {
      setLoading(false);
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
    <Page title="Attach Audio">
      <Stack spacing={2} sx={{ marginTop: 2 }}>
        <Alert severity="info">
          Unattached tab-audio captures. Pick one, then pick a draft note to
          attach its audio to — no stabbur editor tab needs to be open.
        </Alert>
        {!loading && captures.length === 0 && (
          <Typography color="text.secondary">No unattached audio captures.</Typography>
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
