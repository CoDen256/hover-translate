// D7: the only place smia's and stabbur's language-code vocabularies are
// reconciled. smia speaks `nb` (its dictcc_static `_PAIRS` and `/examples`
// are keyed `nb`); stabbur's `notes.source_lang` convention is `no`.
// Captured `translations` keep smia's own codes verbatim — only
// `source_lang` goes through this mapping.
const SMIA_TO_STABBUR_SOURCE_LANG: Record<string, string> = {
  nb: "no",
};

export function toStabburSourceLang(smiaLanguageCode: string): string {
  return SMIA_TO_STABBUR_SOURCE_LANG[smiaLanguageCode] ?? smiaLanguageCode;
}
