import { FC, useEffect, useMemo } from "react";
import { useForm, Controller } from "react-hook-form";
import Autocomplete from "@mui/material/Autocomplete";
import Box from "@mui/material/Box";
import Chip from "@mui/material/Chip";
import Stack from "@mui/material/Stack";
import FormControl from "@mui/material/FormControl";
import Button from "@mui/material/Button";
import FormControlLabel from "@mui/material/FormControlLabel";
import FormHelperText from "@mui/material/FormHelperText";
import Switch from "@mui/material/Switch";
import TextField from "@mui/material/TextField";
import Alert from "@mui/material/Alert";
import Divider from "@mui/material/Divider";
import Typography from "@mui/material/Typography";

import { LeftClickAction, SettingsFormValues } from "../model/types/schema.ts";
import { SettingsFormSkeleton } from "./skeletons/SettingsFormSkeleton.tsx";
import { SettingsSelect } from "@/shared/ui/SettingsSelect/SettingsSelect.tsx";
import { initialFormValues } from "../model/consts/initialValues.ts";
import { ConfirmationModal } from "@/shared/ui/ConfirmationModal/ConfirmationModal.tsx";
import { BackendConfigForm } from "./BackendConfigForm.tsx";
import { useTranslation } from "react-i18next";
import { MenuItemType } from "@/shared/types/types.ts";
import languageCatalog from "@shared/consts/languageCatalog.json";
import { SMIA_PROVIDERS } from "@shared/consts/smiaProviders.ts";

const PROVIDER_OPTIONS: MenuItemType[] = SMIA_PROVIDERS.map((p) => ({ value: p.key, label: p.label }));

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

  const leftClickActionOptions: MenuItemType<LeftClickAction>[]  = [
    { value: "save-to-dictionary", label: t("fields.leftClickAction.options.saveToDictionary") },
    { value: "copy-original", label: t("fields.leftClickAction.options.copyOriginal") },
    { value: "copy-translation", label: t("fields.leftClickAction.options.copyTranslation") },
    { value: "nothing", label: t("fields.leftClickAction.options.nothing") },
  ];

  const watchProviders = watch("providers") ?? [];
  const watchTargetLanguages = watch("targetLanguages") ?? [];
  const requestCost = watchProviders.length * watchTargetLanguages.length;

  const handleChangeSwitch = (field: keyof SettingsFormValues, value: boolean) => {
    setValue(field, value, { shouldDirty: true });
    handleSubmit(onSubmit)();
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
    <Box component="form" onSubmit={handleSubmit(onSubmit)}>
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
                handleSubmit(onSubmit)();
              }}
              options={sourceOptions}
            />
          )}
        />
        <Controller
          name="providers"
          control={control}
          render={({ field }) => (
            <Autocomplete
              multiple
              options={PROVIDER_OPTIONS}
              getOptionLabel={(o) => o.label}
              value={PROVIDER_OPTIONS.filter(o => (field.value ?? []).includes(o.value))}
              onChange={(_, selected) => {
                setValue("providers", selected.map(o => o.value), { shouldDirty: true });
                handleSubmit(onSubmit)();
              }}
              renderTags={(values, getTagProps) =>
                values.map((o, i) => <Chip {...getTagProps({ index: i })} key={o.value} label={o.label} size="small" />)
              }
              renderInput={(params) => (
                <TextField {...params} size="small" label="Providers (display order)" />
              )}
            />
          )}
        />
        <Controller
          name="targetLanguages"
          control={control}
          render={({ field }) => (
            <Autocomplete
              multiple
              options={LANGUAGE_OPTIONS}
              getOptionLabel={(o) => o.label}
              value={LANGUAGE_OPTIONS.filter(o => (field.value ?? []).includes(o.value))}
              onChange={(_, selected) => {
                setValue("targetLanguages", selected.map(o => o.value), { shouldDirty: true });
                handleSubmit(onSubmit)();
              }}
              renderTags={(values, getTagProps) =>
                values.map((o, i) => <Chip {...getTagProps({ index: i })} key={o.value} label={o.label} size="small" />)
              }
              renderInput={(params) => (
                <TextField {...params} size="small" label="Target languages (display order)" />
              )}
            />
          )}
        />
        <Alert severity={requestCost > 6 ? "warning" : "info"}>
          {watchProviders.length} provider{watchProviders.length === 1 ? "" : "s"} × {watchTargetLanguages.length} language{watchTargetLanguages.length === 1 ? "" : "s"} = {requestCost} request{requestCost === 1 ? "" : "s"} per hovered word (no prefetch).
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
                handleSubmit(onSubmit)();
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
                handleSubmit(onSubmit)();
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
          name="leftClickAction"
          control={control}
          render={({ field }) => (
            <SettingsSelect
              id="leftClickAction"
              label={t("fields.leftClickAction.label")}
              tooltip={t("fields.leftClickAction.tooltip")}
              value={field.value}
              onChange={(value) => {
                setValue("leftClickAction", value as LeftClickAction, { shouldDirty: true });
                handleSubmit(onSubmit)();
              }}
              options={leftClickActionOptions}
            />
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
