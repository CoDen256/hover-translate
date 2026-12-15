// smia-api-realignment SA2: the service splits one lookup into two kinds —
// `/translations` (machine translation, one unlabelled rendering per
// provider) and `/definitions` (dictionary entries grouped by pos/gender).
// `google` is registered for both, so a kind travels alongside the provider
// wherever a cell is keyed (translationCore.ts, buildTranslationsBlock.ts).
export type SmiaLookupKind = "machineTranslation" | "dictionary";

export interface SmiaCandidate {
  text: string;
  context?: string;
}

export interface SmiaTranslationResult {
  provider: string;
  candidates: SmiaCandidate[];
}

// senses.py's shared shape (`/definitions` candidate):
// {entry, pos?, gender?, definitions: [item]}, item: {definition?:
// {nb?: [str], en?: [str], de?: [str]}, complement?, labels?, examples?}.
// `definition[lang]` is the entry's own EXPLANATION in that language, not a
// translation of `entry` into it — `entry` itself does not vary by language.
export interface SmiaDefinitionItem {
  definition?: Record<string, string[]>;
  complement?: string;
  labels?: string[];
  examples?: Array<Record<string, string>>;
}

export interface SmiaDefinitionCandidate {
  entry: string;
  pos?: string;
  gender?: string;
  definitions: SmiaDefinitionItem[];
}

export interface SmiaDefinitionsResult {
  provider: string;
  headword: string;
  candidates: SmiaDefinitionCandidate[];
}

// `GET /providers`' own shape: one array per kind it registers providers
// for, plus a `counts` object. Kind keys are smia's own ("translations",
// "definitions", "links", ...) — NOT the extension's `SmiaLookupKind` names.
export interface SmiaProvidersResponse {
  translations?: string[];
  definitions?: string[];
  links?: string[];
  counts?: Record<string, number>;
  [kind: string]: string[] | Record<string, number> | undefined;
}

export class SmiaTransportError extends Error {
  constructor(message: string, public readonly cause?: unknown) {
    super(message);
    this.name = "SmiaTransportError";
  }
}

export class SmiaNotConfiguredError extends Error {
  constructor() {
    super("smia is not configured — set a backend host and smia token in Settings.");
    this.name = "SmiaNotConfiguredError";
  }
}
