import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Button from "@mui/material/Button";
import { FC, useCallback, useEffect } from "react";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";

import { ConfirmationModal } from "@/shared/ui/ConfirmationModal/ConfirmationModal.tsx";
import { initialFormValues } from "../model/consts/initialValues.ts";
import { CustomizeFormValues } from "../model/types/schema.ts";
import { TOOLTIP_SIZE_ITEMS } from "../model/consts/menuItems.ts";
import { CustomizeFormSkeleton } from "./skeletons/CustomizeFormSkeleton.tsx";
import { ControlledSettingsSelect } from "./ControlledSettingsSelect.tsx";

interface CustomizeFormProps {
  initialValues: CustomizeFormValues;
  onSubmit: (values: CustomizeFormValues) => Promise<void>;
  loading: boolean;
}

export const CustomizeForm: FC<CustomizeFormProps> = ({
  initialValues,
  onSubmit,
  loading,
}) => {
  const { t } = useTranslation("customize");
  const { control, handleSubmit, setValue, reset } = useForm<CustomizeFormValues>({
    defaultValues: initialValues,
  });

  useEffect(() => {
    reset(initialValues);
  }, [initialValues, reset]);

  const resetFormToDefault = useCallback(() => {
    reset(initialFormValues);
    handleSubmit(onSubmit)();
  }, [onSubmit, reset, handleSubmit]);

  if (loading) {
    return <CustomizeFormSkeleton/>;
  }

  return (
    <Box component="form" onSubmit={handleSubmit(onSubmit)}>
      <Stack spacing={2}>
        <ControlledSettingsSelect
          name="size"
          control={control}
          label={t("fields.size.label")}
          tooltip={t("fields.size.tooltip")}
          options={TOOLTIP_SIZE_ITEMS}
          onSubmit={onSubmit}
          setValue={setValue}
          handleSubmit={handleSubmit}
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
