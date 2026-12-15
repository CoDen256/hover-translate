import { FC } from "react";
import { Controller, Control, UseFormSetValue, UseFormHandleSubmit } from "react-hook-form";
import Autocomplete from "@mui/material/Autocomplete";
import Box from "@mui/material/Box";
import Chip from "@mui/material/Chip";
import FormControlLabel from "@mui/material/FormControlLabel";
import Switch from "@mui/material/Switch";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";

import { SettingsFormValues } from "../model/types/schema.ts";
import { MenuItemType } from "@/shared/types/types.ts";

export type LookupKindKey = "machineTranslation" | "dictionary";

interface LookupKindFieldsProps {
  kindKey: LookupKindKey;
  title: string;
  description: string;
  control: Control<SettingsFormValues>;
  setValue: UseFormSetValue<SettingsFormValues>;
  handleSubmit: UseFormHandleSubmit<SettingsFormValues>;
  onSubmit: (values: SettingsFormValues) => Promise<void>;
  languageOptions: MenuItemType[];
  // smia-api-realignment SA1: providers offered for THIS kind, discovered
  // from the service — null means discovery hasn't resolved yet (or failed),
  // in which case the stored selection is shown as-is and never filtered
  // (SA-04: an outage must not be able to wipe configuration).
  discoveredProviders: string[] | null;
  discoveryError: string | null;
}

export const LookupKindFields: FC<LookupKindFieldsProps> = ({
  kindKey,
  title,
  description,
  control,
  setValue,
  handleSubmit,
  onSubmit,
  languageOptions,
  discoveredProviders,
  discoveryError,
}) => {
  return (
    <Box sx={{ border: "1px solid rgba(255,255,255,0.12)", borderRadius: 1, p: 1.5 }}>
      <Controller
        name={`${kindKey}.enabled`}
        control={control}
        render={({ field }) => (
          <FormControlLabel
            control={
              <Switch
                checked={field.value}
                onChange={(_, checked) => {
                  setValue(`${kindKey}.enabled`, checked, { shouldDirty: true });
                  handleSubmit(onSubmit)();
                }}
              />
            }
            label={title}
          />
        )}
      />
      <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 1 }}>
        {description}
      </Typography>

      <Controller
        name={`${kindKey}.providers`}
        control={control}
        render={({ field }) => {
          const selected: string[] = field.value ?? [];
          // SA-03: a stored provider the service no longer offers is shown
          // as gone — struck through, filtered out on save — never silently
          // requested forever. With discovery unresolved/failed, every
          // stored value is treated as known (SA-04).
          const known = discoveredProviders ?? selected;
          const options = Array.from(new Set([...known, ...selected]));

          return (
            <Autocomplete
              multiple
              options={options}
              getOptionLabel={(o) => o}
              value={selected}
              onChange={(_, values) => {
                setValue(`${kindKey}.providers`, values, { shouldDirty: true });
                handleSubmit(onSubmit)();
              }}
              renderTags={(values, getTagProps) =>
                values.map((value, i) => {
                  const gone = discoveredProviders !== null && !discoveredProviders.includes(value);
                  return (
                    <Chip
                      {...getTagProps({ index: i })}
                      key={value}
                      label={gone ? `${value} (gone)` : value}
                      size="small"
                      color={gone ? "error" : "default"}
                    />
                  );
                })
              }
              renderInput={(params) => (
                <TextField {...params} size="small" label="Providers (display order)" />
              )}
            />
          );
        }}
      />

      <Controller
        name={`${kindKey}.targetLanguages`}
        control={control}
        render={({ field }) => (
          <Autocomplete
            multiple
            options={languageOptions}
            getOptionLabel={(o) => o.label}
            value={languageOptions.filter((o) => (field.value ?? []).includes(o.value))}
            onChange={(_, selectedOptions) => {
              setValue(`${kindKey}.targetLanguages`, selectedOptions.map((o) => o.value), { shouldDirty: true });
              handleSubmit(onSubmit)();
            }}
            renderTags={(values, getTagProps) =>
              values.map((o, i) => <Chip {...getTagProps({ index: i })} key={o.value} label={o.label} size="small" />)
            }
            renderInput={(params) => (
              <TextField {...params} size="small" label="Target languages (display order)" sx={{ mt: 1 }} />
            )}
          />
        )}
      />

      <Typography variant="caption" color={discoveryError ? "error" : "text.secondary"} display="block" sx={{ mt: 1 }}>
        {discoveryError
          ? `Could not list smia's providers — keeping the stored selection (${discoveryError})`
          : discoveredProviders
            ? `${discoveredProviders.length} provider${discoveredProviders.length === 1 ? "" : "s"} offered by smia`
            : "Checking which providers smia offers…"}
      </Typography>
    </Box>
  );
};
