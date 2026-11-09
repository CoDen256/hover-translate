// Static catalog of smia's `/translations` providers (smia adapters/*.py's
// registry.register("translations", <key>, ...) calls). Not fetched live —
// the operator picks an ordered subset in Settings; "test connection"
// confirms the configured host/token can reach smia at all, not which
// providers are registered there today.
export interface SmiaProviderOption {
  key: string;
  label: string;
}

export const SMIA_PROVIDERS: SmiaProviderOption[] = [
  { key: "dictcc_static", label: "dict.cc (static)" },
  { key: "dictcc_api", label: "dict.cc (API)" },
  { key: "google", label: "Google" },
  { key: "bing", label: "Bing" },
  { key: "deepl", label: "DeepL" },
];
