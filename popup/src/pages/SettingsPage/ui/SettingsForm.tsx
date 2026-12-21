import { FC, useEffect, useMemo, useState } from "react";
import { useForm, Controller } from "react-hook-form";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import FormControl from "@mui/material/FormControl";
import Button from "@mui/material/Button";
import FormControlLabel from "@mui/material/FormControlLabel";
import FormHelperText from "@mui/material/FormHelperText";
import Switch from "@mui/material/Switch";
import Alert from "@mui/material/Alert";
import Divider from "@mui/material/Divider";
import Typography from "@mui/material/Typography";

import { SettingsFormValues } from "../model/types/schema.ts";
import { SettingsFormSkeleton } from "./skeletons/SettingsFormSkeleton.tsx";
import { SettingsSelect } from "@/shared/ui/SettingsSelect/SettingsSelect.tsx";
import { LookupKindFields } from "./LookupKindFields.tsx";
import { initialFormValues } from "../model/consts/initialValues.ts";
import { ConfirmationModal } from "@/shared/ui/ConfirmationModal/ConfirmationModal.tsx";
import { BackendConfigForm } from "./BackendConfigForm.tsx";
import { useTranslation } from "react-i18next";
import { SmiaClient } from "@shared/translators/SmiaClient.ts";
import { MenuItemType } from "@/shared/types/types.ts";
import languageCatalog from "@shared/consts/languageCatalog.json";

const smiaClient = new SmiaClient();

const getLanguageName = (code: string, locale: string = "en") => {
  const displayNames = new Intl.DisplayNames(locale, { type: "language" });
  return displayNames.of(code);
};

const LANGUAGE_OPTIONS: MenuItemType[] = languageCatalog.targetLanguages.map((language) => ({
  value: language.code,
  label: language.name || getLanguageName(language.code) || language.code,
}));

interface SettingsFormProps {
  initialValues: SettingsFormValues;
  onSubmit: (values: SettingsFormValues) => Promise<void>;
  loading: boolean;
}

export const SettingsForm: FC<SettingsFormProps> = ({
  initialValues,
  onSubmit,
  loading,
}) => {
  const { t } = useTranslation("settings");
  const { control, handleSubmit, setValue, watch, reset } = useForm<SettingsFormValues>({
    defaultValues: initialValues,
  });

  useEffect(() => {
    reset(initialValues);
  }, [initialValues, reset]);

  // SA1/SA-05: discovered from the service rather than read from a bundled
  // list — the extension already calls `GET /providers` to test
  // connectivity; this is that same call, kept. `null` means "not resolved
  // yet" and also "could not be resolved" (SA-04) — both leave the stored
  // selection exactly as it is; only a successful fetch can show something
  // as gone or filter it out on save.
  const [discoveredProviders, setDiscoveredProviders] = useState<{
    machineTranslation: string[] | null;
    dictionary: string[] | null;
  }>({ machineTranslation: null, dictionary: null });
  const [discoveryError, setDiscoveryError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    smiaClient.getProviders().then((body) => {
      if (cancelled) return;
      setDiscoveredProviders({
        machineTranslation: body.translations ?? [],
        dictionary: body.definitions ?? [],
      });
      setDiscoveryError(null);
    }).catch((error) => {
      if (cancelled) return;
      setDiscoveryError(error instanceof Error ? error.message : "smia unreachable");
    });
    return () => { cancelled = true; };
  }, []);

  const watchMachineTranslation = watch("machineTranslation");
  const watchDictionary = watch("dictionary");
  const requestCost =
    (watchMachineTranslation?.enabled ? watchMachineTranslation.providers.length * watchMachineTranslation.targetLanguages.length : 0) +
    (watchDictionary?.enabled ? watchDictionary.providers.length * watchDictionary.targetLanguages.length : 0);

  // SA-03/SA-04: a provider the service no longer offers is dropped from the
  // stored selection on save — but only when discovery actually succeeded;
  // an outage must never be able to wipe configuration.
  const dropGoneProviders = (values: SettingsFormValues): SettingsFormValues => ({
    ...values,
    machineTranslation: {
      ...values.machineTranslation,
      providers: discoveredProviders.machineTranslation
        ? values.machineTranslation.providers.filter((p) => discoveredProviders.machineTranslation!.includes(p))
        : values.machineTranslation.providers,
    },
    dictionary: {
      ...values.dictionary,
      providers: discoveredProviders.dictionary
        ? values.dictionary.providers.filter((p) => discoveredProviders.dictionary!.includes(p))
        : values.dictionary.providers,
    },
  });

  const handleSubmitWithDiscovery = (values: SettingsFormValues) => onSubmit(dropGoneProviders(values));

  const handleChangeSwitch = (field: keyof SettingsFormValues, value: boolean) => {
    setValue(field, value, { shouldDirty: true });
    handleSubmit(handleSubmitWithDiscovery)();
  };

  const resetFormToDefault = () => {
    reset(initialFormValues);
    onSubmit(initialFormValues);
  };

  const sourceOptions = useMemo(() => {
    return languageCatalog.sourceLanguages.map((language) => ({
      value: language.code,
      label: language.name || getLanguageName(language.code) || language.code,
    }));
  }, []);

  if (loading) {
    return <SettingsFormSkeleton/>;
  }

  return (
    <Box component="form" onSubmit={handleSubmit(handleSubmitWithDiscovery)}>
      <Stack spacing={2}>
        <Typography variant="subtitle2">Backend</Typography>
        <BackendConfigForm />

        <Divider />
        <Typography variant="subtitle2">Translation</Typography>

        <Controller
          name="sourceLanguageCode"
          control={control}
          render={({ field }) => (
            <SettingsSelect
              id="sourceLanguageCode"
              label={t("fields.sourceLanguageCode.label")}
              tooltip={t("fields.sourceLanguageCode.tooltip")}
              value={field.value}
              onChange={(value) => {
                setValue("sourceLanguageCode", value, { shouldDirty: true });
                handleSubmit(handleSubmitWithDiscovery)();
              }}
              options={sourceOptions}
            />
          )}
        />
        <Stack spacing={1.5}>
          <LookupKindFields
            kindKey="machineTranslation"
            title="Translation"
            description="Machine translation — one unlabelled rendering per provider (/translations)."
            control={control}
            setValue={setValue}
            handleSubmit={handleSubmit}
            onSubmit={handleSubmitWithDiscovery}
            languageOptions={LANGUAGE_OPTIONS}
            discoveredProviders={discoveredProviders.machineTranslation}
            discoveryError={discoveryError}
          />
          <LookupKindFields
            kindKey="dictionary"
            title="Dictionary"
            description="Dictionary entries — part of speech, gender and sense items (/definitions). Off restores exactly the pre-dictionary tooltip."
            control={control}
            setValue={setValue}
            handleSubmit={handleSubmit}
            onSubmit={handleSubmitWithDiscovery}
            languageOptions={LANGUAGE_OPTIONS}
            discoveredProviders={discoveredProviders.dictionary}
            discoveryError={discoveryError}
          />
        </Stack>
        <Alert severity={requestCost > 6 ? "warning" : "info"}>
          {requestCost} request{requestCost === 1 ? "" : "s"} per hovered word across both lookups (no prefetch).
        </Alert>
        <Controller
          name="maxCandidatesPerCell"
          control={control}
          render={({ field }) => (
            <SettingsSelect
              id="maxCandidatesPerCell"
              label="Max candidates per cell"
              tooltip="Caps how many senses/candidates one matrix cell shows — useful for dict.cc, which can return many for one word."
              value={String(field.value ?? 0)}
              onChange={(value) => {
                setValue("maxCandidatesPerCell", Number(value), { shouldDirty: true });
                handleSubmit(handleSubmitWithDiscovery)();
              }}
              options={[
                { value: "0", label: "No limit" },
                { value: "1", label: "1" },
                { value: "2", label: "2" },
                { value: "3", label: "3" },
                { value: "5", label: "5" },
              ]}
            />
          )}
        />

        <Divider />
        <Typography variant="subtitle2">Behaviour</Typography>

        <Controller
          name="autoPause"
          control={control}
          render={({ field }) => (
            <FormControl fullWidth title={t("fields.autoPause.tooltip")}>
              <FormControlLabel
                control={
                  <Switch
                    checked={field.value}
                    onChange={(_, checked) => handleChangeSwitch("autoPause", checked)}
                  />
                }
                label={t("fields.autoPause.label")}
              />
              <FormHelperText>
                {t("fields.autoPause.helperText")}
              </FormHelperText>
            </FormControl>
          )}
        />
        <Controller
          name="replaySeconds"
          control={control}
          render={() => (
            <SettingsSelect
              id="replaySeconds"
              label={t("fields.replaySeconds.label")}
              tooltip={t("fields.replaySeconds.tooltip")}
              value={String(watch("replaySeconds") ?? 3)}
              onChange={(value) => {
                setValue("replaySeconds", Number(value), { shouldDirty: true });
                handleSubmit(handleSubmitWithDiscovery)();
              }}
              options={[
                { value: "0", label: t("fields.replaySeconds.options.disabled") },
                { value: "2", label: t("fields.replaySeconds.options.seconds", { n: 2 }) },
                { value: "3", label: t("fields.replaySeconds.options.seconds", { n: 3 }) },
                { value: "5", label: t("fields.replaySeconds.options.seconds", { n: 5 }) },
                { value: "10", label: t("fields.replaySeconds.options.seconds", { n: 10 }) },
              ]}
            />
          )}
        />
        <Controller
          name="alwaysMultipleSelection"
          control={control}
          render={({ field }) => (
            <FormControl fullWidth title={t("fields.alwaysMultipleSelection.tooltip")}>
              <FormControlLabel
                control={
                  <Switch
                    checked={field.value}
                    onChange={(_, checked) => handleChangeSwitch("alwaysMultipleSelection", checked)}
                  />
                }
                label={t("fields.alwaysMultipleSelection.label")}
              />
              <FormHelperText>
                {t("fields.alwaysMultipleSelection.helperText")}
              </FormHelperText>
            </FormControl>
          )}
        />
        <Controller
          name="showNotifications"
          control={control}
          render={({ field }) => (
            <FormControl fullWidth title={t("fields.showNotifications.tooltip")}>
              <FormControlLabel
                control={
                  <Switch
                    checked={field.value}
                    onChange={(_, checked) => handleChangeSwitch("showNotifications", checked)}
                  />
                }
                label={t("fields.showNotifications.label")}
              />
              <FormHelperText>
                {t("fields.showNotifications.helperText")}
              </FormHelperText>
            </FormControl>
          )}
        />
        <Divider />
        <Typography variant="subtitle2">{t("fields.segmentRecording.groupTitle")}</Typography>
        <Controller
          name="segmentRecording.padBeforeSeconds"
          control={control}
          render={() => (
            <SettingsSelect
              id="segmentRecordingPadBefore"
              label={t("fields.segmentRecording.padBeforeSeconds.label")}
              tooltip={t("fields.segmentRecording.padBeforeSeconds.tooltip")}
              value={String(watch("segmentRecording.padBeforeSeconds") ?? 1)}
              onChange={(value) => {
                setValue("segmentRecording.padBeforeSeconds", Number(value), { shouldDirty: true });
                handleSubmit(handleSubmitWithDiscovery)();
              }}
              options={[
                { value: "0", label: "0s" },
                { value: "0.5", label: "0.5s" },
                { value: "1", label: "1s" },
                { value: "1.5", label: "1.5s" },
                { value: "2", label: "2s" },
              ]}
            />
          )}
        />
        <Controller
          name="segmentRecording.padAfterSeconds"
          control={control}
          render={() => (
            <SettingsSelect
              id="segmentRecordingPadAfter"
              label={t("fields.segmentRecording.padAfterSeconds.label")}
              tooltip={t("fields.segmentRecording.padAfterSeconds.tooltip")}
              value={String(watch("segmentRecording.padAfterSeconds") ?? 1)}
              onChange={(value) => {
                setValue("segmentRecording.padAfterSeconds", Number(value), { shouldDirty: true });
                handleSubmit(handleSubmitWithDiscovery)();
              }}
              options={[
                { value: "0", label: "0s" },
                { value: "0.5", label: "0.5s" },
                { value: "1", label: "1s" },
                { value: "1.5", label: "1.5s" },
                { value: "2", label: "2s" },
              ]}
            />
          )}
        />
        <Controller
          name="segmentRecording.hardCapSeconds"
          control={control}
          render={() => (
            <SettingsSelect
              id="segmentRecordingHardCap"
              label={t("fields.segmentRecording.hardCapSeconds.label")}
              tooltip={t("fields.segmentRecording.hardCapSeconds.tooltip")}
              value={String(watch("segmentRecording.hardCapSeconds") ?? 20)}
              onChange={(value) => {
                setValue("segmentRecording.hardCapSeconds", Number(value), { shouldDirty: true });
                handleSubmit(handleSubmitWithDiscovery)();
              }}
              options={[
                { value: "10", label: t("fields.replaySeconds.options.seconds", { n: 10 }) },
                { value: "15", label: t("fields.replaySeconds.options.seconds", { n: 15 }) },
                { value: "20", label: t("fields.replaySeconds.options.seconds", { n: 20 }) },
                { value: "30", label: t("fields.replaySeconds.options.seconds", { n: 30 }) },
                { value: "60", label: t("fields.replaySeconds.options.seconds", { n: 60 }) },
              ]}
            />
          )}
        />
        <Controller
          name="segmentRecording.defaultSelection"
          control={control}
          render={() => (
            <SettingsSelect
              id="segmentRecordingDefaultSelection"
              label={t("fields.segmentRecording.defaultSelection.label")}
              tooltip={t("fields.segmentRecording.defaultSelection.tooltip")}
              value={String(watch("segmentRecording.defaultSelection") ?? "cue")}
              onChange={(value) => {
                setValue("segmentRecording.defaultSelection", value as "cue" | "full", { shouldDirty: true });
                handleSubmit(handleSubmitWithDiscovery)();
              }}
              options={[
                { value: "cue", label: t("fields.segmentRecording.defaultSelection.options.cue") },
                { value: "full", label: t("fields.segmentRecording.defaultSelection.options.full") },
              ]}
            />
          )}
        />
        <Controller
          name="segmentRecording.noCueFallback"
          control={control}
          render={() => (
            <SettingsSelect
              id="segmentRecordingNoCueFallback"
              label={t("fields.segmentRecording.noCueFallback.label")}
              tooltip={t("fields.segmentRecording.noCueFallback.tooltip")}
              value={String(watch("segmentRecording.noCueFallback") ?? "hide")}
              onChange={(value) => {
                setValue("segmentRecording.noCueFallback", value as "hide" | "manual", { shouldDirty: true });
                handleSubmit(handleSubmitWithDiscovery)();
              }}
              options={[
                { value: "hide", label: t("fields.segmentRecording.noCueFallback.options.hide") },
                { value: "manual", label: t("fields.segmentRecording.noCueFallback.options.manual") },
              ]}
            />
          )}
        />
        <Controller
          name="segmentRecording.restorePosition"
          control={control}
          render={({ field }) => (
            <FormControl fullWidth title={t("fields.segmentRecording.restorePosition.tooltip")}>
              <FormControlLabel
                control={
                  <Switch
                    checked={field.value}
                    onChange={(_, checked) => {
                      setValue("segmentRecording.restorePosition", checked, { shouldDirty: true });
                      handleSubmit(handleSubmitWithDiscovery)();
                    }}
                  />
                }
                label={t("fields.segmentRecording.restorePosition.label")}
              />
            </FormControl>
          )}
        />
        <Controller
          name="segmentRecording.muteDuringTake"
          control={control}
          render={({ field }) => (
            <FormControl fullWidth title={t("fields.segmentRecording.muteDuringTake.tooltip")}>
              <FormControlLabel
                control={
                  <Switch
                    checked={field.value}
                    onChange={(_, checked) => {
                      setValue("segmentRecording.muteDuringTake", checked, { shouldDirty: true });
                      handleSubmit(handleSubmitWithDiscovery)();
                    }}
                  />
                }
                label={t("fields.segmentRecording.muteDuringTake.label")}
              />
            </FormControl>
          )}
        />

        <ConfirmationModal
          trigger={(
            <Button
              variant="text"
              color="error"
              fullWidth
              title={t("actions.reset.tooltip")}
            >
              {t("actions.reset.text")}
            </Button>
          )}
          title={t("modals.reset.title")}
          description={t("modals.reset.description")}
          actionText={t("modals.reset.action")}
          onConfirm={resetFormToDefault}
        />
      </Stack>
    </Box>
  );
};
