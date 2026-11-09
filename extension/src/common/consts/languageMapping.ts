// D7: the only place language-code vocabularies are reconciled between
// smia/stabbur and the operator-facing UI.
//
// - smia (every provider — dictcc_api/dictcc_static/google/bing/deepl) is
//   strict: Norwegian Bokmål is `nb`, full stop. `dictcc_api` rejects any
//   other code for that pair outright.
// - stabbur's `notes.source_lang` convention is `no`.
// - The extension's own language catalog (`consts/languageCatalog.json`,
//   inherited from Google's public translate API's own code list) lists
//   Norwegian as `no` — that is what the operator picks in Settings, what
//   gets cached, and what's displayed. Only the wire request to smia gets
//   remapped; the extension's internal model and the local Google
//   fallback (which hits Google's real endpoint directly, and genuinely
//   does use `no`) are untouched.
const UI_TO_SMIA_LANGUAGE: Record<string, string> = {
  no: "nb",
};

const SMIA_TO_STABBUR_SOURCE_LANG: Record<string, string> = {
  nb: "no",
};

export function toSmiaLanguageCode(uiLanguageCode: string): string {
  return UI_TO_SMIA_LANGUAGE[uiLanguageCode] ?? uiLanguageCode;
}

export function toStabburSourceLang(smiaLanguageCode: string): string {
  return SMIA_TO_STABBUR_SOURCE_LANG[smiaLanguageCode] ?? smiaLanguageCode;
}
