import i18n from "i18next";
import { initReactI18next } from "react-i18next";

import Backend from "i18next-http-backend";

import "dayjs/locale/en";

import dayjs from "dayjs";

const baseUrl = chrome.runtime.getURL("/");

const supportedLanguages = ["en"];

i18n
  .use(Backend)
  .use(initReactI18next)
  .init({
    lng: "en",
    fallbackLng: "en",
    supportedLngs: supportedLanguages,
    nonExplicitSupportedLngs: false,
    ns: ["messages", "modals", "settings", "customize", "dictionary", "about", "common", "debug"],
    backend: {
      loadPath: `${baseUrl}_locales/{{lng}}/{{ns}}.json`,
    },
    interpolation: {
      escapeValue: false, // not needed for react as it escapes by default
    }
  });

dayjs.locale("en");

export default i18n;
