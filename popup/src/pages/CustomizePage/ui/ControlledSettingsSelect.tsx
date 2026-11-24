import { FC } from "react";
import { Control, Controller } from "react-hook-form";
import { SettingsSelect } from "@/shared/ui/SettingsSelect/SettingsSelect.tsx";
import { CustomizeFormValues, TooltipSize } from "../model/types/schema.ts";


interface ControlledSettingsSelectProps {
  name: keyof CustomizeFormValues;
  control: Control<CustomizeFormValues>;
  label: string;
  tooltip: string;
  options: Array<{ value: string; label: string }>;
  onSubmit: (values: CustomizeFormValues) => Promise<void>;
  setValue: (name: "size", value: TooltipSize, options?: { shouldDirty?: boolean }) => void;
  handleSubmit: (onSubmit: (values: CustomizeFormValues) => Promise<void>) => () => void;
}

export const ControlledSettingsSelect: FC<ControlledSettingsSelectProps> = ({
  name,
  control,
  label,
  tooltip,
  options,
  onSubmit,
  setValue,
  handleSubmit,
}) => (
  <Controller
    name={name}
    control={control}
    render={({ field }) => (
      <SettingsSelect
        id={name}
        label={label}
        tooltip={tooltip}
        value={field.value}
        onChange={(value) => {
          setValue("size", value as TooltipSize, { shouldDirty: true });
          handleSubmit(onSubmit)();
        }}
        options={options}
      />
    )}
  />
);
