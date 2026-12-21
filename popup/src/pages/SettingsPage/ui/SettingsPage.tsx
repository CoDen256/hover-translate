import { FC, useCallback, useEffect, useState } from "react";
import { SettingsFormValues } from "../model/types/schema.ts";
import { Page } from "@/shared/ui/Page/Page.tsx";
import { useStorage } from "@/shared/lib/hooks/useStorage.ts";
import { initialFormValues } from "../model/consts/initialValues.ts";
import { useTranslation } from "react-i18next";
import { SettingsForm } from "./SettingsForm.tsx";
import { useNotifications } from "@toolpad/core";
import { normalizeSettings } from "@shared/consts/defaultValues.ts";

const SettingsPage: FC = () => {
  const [initialValues, setInitialValues] = useState<SettingsFormValues>(initialFormValues);
  const [loading, setLoading] = useState<boolean>(false);

  const { t } = useTranslation("settings");

  const { set, get } = useStorage();

  const notifications = useNotifications();

  const setInitialSettings = useCallback(async () => {
    setLoading(true);
    try {
      const settings = await get<unknown>("settings", "sync");
      setInitialValues(normalizeSettings(settings));
    } catch (error) {
      const errorMessage = "Failed to get settings";
      notifications.show(errorMessage, { severity: "error", autoHideDuration: 5000 });
      console.error(errorMessage, error);
    } finally {
      setLoading(false);
    }
  }, [get, notifications]);

  useEffect(() => {
    setInitialSettings();
  }, [setInitialSettings]);

  const handleSubmit = useCallback(async (values: SettingsFormValues) => {
    try {
      await set<SettingsFormValues>("settings", values, "sync");
      setInitialValues(values);
    } catch (error) {
      const errorMessage = "Failed to save settings";
      notifications.show(errorMessage, { severity: "error", autoHideDuration: 5000 });
      console.error(errorMessage, error);
      setInitialSettings();
    }
  }, [notifications, set, setInitialSettings]);

  return (
    <Page title={t("pageTitle")}>
      <SettingsForm
        initialValues={initialValues}
        onSubmit={handleSubmit}
        loading={loading}
      />
    </Page>
  );
};

export default SettingsPage;
