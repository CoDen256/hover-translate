import { FC, useCallback, useEffect, useState } from "react";
import { Page } from "@/shared/ui/Page/Page.tsx";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Button from "@mui/material/Button";
import Alert from "@mui/material/Alert";
import { useNotifications } from "@toolpad/core";

import { useStorage } from "@/shared/lib/hooks/useStorage.ts";
import { SettingsFormValues } from "@/pages/SettingsPage/model/types/schema.ts";
import { initialFormValues } from "@/pages/SettingsPage/model/consts/initialValues.ts";
import { SettingsSelect } from "@/shared/ui/SettingsSelect/SettingsSelect.tsx";
import { StabburClient } from "@shared/services/StabburClient.ts";
import { SmiaClient } from "@shared/translators/SmiaClient.ts";
import { toSmiaLanguageCode, toStabburSourceLang } from "@shared/consts/languageMapping.ts";
import { NoteTranslation, NoteType } from "@shared/types/stabbur.ts";

const NOTE_TYPE_OPTIONS = [
  { value: "word", label: "Word" },
  { value: "expression", label: "Expression" },
  { value: "listening", label: "Listening" },
  { value: "pronunciation", label: "Pronunciation" },
  { value: "grammar", label: "Grammar" },
];

const stabburClient = new StabburClient();
const smiaClient = new SmiaClient();

const QuickNotePage: FC = () => {
  const { get } = useStorage();
  const notifications = useNotifications();

  const [settings, setSettings] = useState<SettingsFormValues>(initialFormValues);
  const [text, setText] = useState("");
  const [type, setType] = useState<NoteType>("word");
  const [sourceLang, setSourceLang] = useState("no");
  const [translations, setTranslations] = useState<NoteTranslation[]>([]);
  const [translating, setTranslating] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    get<SettingsFormValues>("settings", "sync").then((stored) => {
      if (!stored) return;
      setSettings(stored);
      setSourceLang(toStabburSourceLang(stored.sourceLanguageCode));
    });
  }, [get]);

  const handleTranslate = useCallback(async () => {
    if (!text.trim()) return;
    setTranslating(true);
    try {
      const provider = settings.providers[0] ?? "google";
      const results = await Promise.all(
        settings.targetLanguages.map((lang) =>
          smiaClient.translate({
            text: text.trim(),
            from: toSmiaLanguageCode(settings.sourceLanguageCode),
            to: toSmiaLanguageCode(lang),
            provider,
          })
            .then((r) => ({ lang, text: r.candidates.map((c) => c.text).join(" / ") }))
            .catch(() => ({ lang, text: "" }))
        )
      );
      setTranslations(results.filter((r) => r.text));
    } catch (error) {
      notifications.show("Translation failed", { severity: "error", autoHideDuration: 5000 });
      console.error(error);
    } finally {
      setTranslating(false);
    }
  }, [notifications, settings, text]);

  const handleSave = useCallback(async () => {
    if (!text.trim()) return;
    setSaving(true);
    try {
      await stabburClient.createNote({
        type,
        source_lang: sourceLang,
        text: text.trim(),
        translations,
      });
      notifications.show("Note saved", { severity: "success", autoHideDuration: 3000 });
      setText("");
      setTranslations([]);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to save note";
      notifications.show(message, { severity: "error", autoHideDuration: 5000 });
      console.error(error);
    } finally {
      setSaving(false);
    }
  }, [notifications, sourceLang, text, translations, type]);

  return (
    <Page title="Quick Note">
      <Stack spacing={2} sx={{ marginTop: 2 }}>
        <Alert severity="info">
          A manual note — not a capture. No page/video provenance is attached;
          origin is set to "manual" and can never later become a capture.
        </Alert>
        <TextField
          label="Text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          multiline
          minRows={2}
          autoFocus
        />
        <SettingsSelect
          id="quickNoteType"
          label="Type"
          value={type}
          onChange={(value) => setType(value as NoteType)}
          options={NOTE_TYPE_OPTIONS}
        />
        <TextField
          label="Source language (stabbur code)"
          value={sourceLang}
          onChange={(e) => setSourceLang(e.target.value)}
          size="small"
        />
        <Stack direction="row" spacing={2}>
          <Button variant="outlined" onClick={handleTranslate} disabled={translating || !text.trim()}>
            Translate
          </Button>
          <Button variant="contained" onClick={handleSave} disabled={saving || !text.trim()}>
            Save note
          </Button>
        </Stack>
        {translations.length > 0 && (
          <Stack spacing={0.5}>
            {translations.map(({ lang, text: translatedText }) => (
              <Stack key={lang} direction="row" spacing={1}>
                <strong>{lang}:</strong>
                <span>{translatedText}</span>
              </Stack>
            ))}
          </Stack>
        )}
      </Stack>
    </Page>
  );
};

export default QuickNotePage;
