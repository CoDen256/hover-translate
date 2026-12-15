import QuickLRU from "quick-lru";
import { state } from "../state/stateManager.ts";
import { StorageService } from "../../common/services/storageService.ts";
import { TranslationCacheData } from "../../common/types/translations.ts";
import { BaseTranslator } from "../../common/translators/baseTranslator.ts";
import { SmiaClient } from "../../common/translators/SmiaClient.ts";
import { SmiaCandidate, SmiaDefinitionCandidate } from "../../common/types/smia.ts";
import { SmiaNotConfiguredError, SmiaTransportError } from "../../common/types/smia.ts";
import { toSmiaLanguageCode } from "../../common/consts/languageMapping.ts";

export interface TranslationCellResult {
  provider: string;
  targetLanguageCode: string;
  sourceLanguageCode: string;
  originalText: string;
  candidates: SmiaCandidate[];
  isFallback: boolean;
  notConfigured?: boolean;
  errorMessage?: string;
}

type TranslationCache = QuickLRU<string, TranslationCellResult>;

type TranslationCacheFromStorage = { key: string; value: TranslationCellResult }[];

export class TranslationCore {
  private translationCache: TranslationCache;
  public currentTranslationData: TranslationCacheData | null;

  constructor(
    private readonly providers: string[],
    private readonly googleFallback: BaseTranslator,
    private readonly smiaClient: SmiaClient = new SmiaClient(),
    private readonly storageService: StorageService = new StorageService(),
  ) {
    this.translationCache = new QuickLRU<string, TranslationCellResult>({ maxSize: 5000 });
    this.currentTranslationData = null;

    this.loadTranslationCache();
  }

  async loadTranslationCache() {
    return this.storageService.get<TranslationCacheFromStorage>("translationCache", "local").then((translationCache) => {
      (translationCache || []).forEach(({ key, value }) => {
        this.translationCache.set(key, value);
      });
      state.cacheLoaded = true;
    });
  }

  saveTranslationCache() {
    const newCacheArray = Array.from(this.translationCache.entries(), ([key, value]) => ({ key, value }));
    this.storageService.set<TranslationCacheFromStorage>("translationCache", newCacheArray, "local");
  }

  /**
   * Resolves one (provider, targetLanguageCode) cell. Callers issue one of
   * these per cell and render on resolution — never Promise.all the set
   * (D3): with no prefetch, awaiting the slowest provider would cost every
   * hover the worst-case latency instead of each cell's own.
   */
  public async translateCell(
    text: string,
    provider: string,
    targetLanguageCode: string,
    signal?: AbortSignal,
  ): Promise<TranslationCellResult> {
    const normalizedText = text.trim();
    const sourceLanguageCode = state.settings.sourceLanguageCode;

    if (!normalizedText) {
      return { provider, targetLanguageCode, sourceLanguageCode, originalText: text, candidates: [], isFallback: false };
    }

    // smia-api-realignment SA2/SA8: `google` is registered for both kinds —
    // this cache is MT-only (translateDictionaryCell below has its own "dict"
    // namespace), but the prefix is kept anyway so the two can never collide
    // if either implementation changes.
    const cacheKey = `mt_${normalizedText}_${sourceLanguageCode}_${targetLanguageCode}_${provider}`;
    const cached = this.translationCache.get(cacheKey);
    if (cached) {
      this.updateCurrentTranslationData(provider, targetLanguageCode, cached);
      return cached;
    }

    const result = await this.resolveCell(normalizedText, text, provider, sourceLanguageCode, targetLanguageCode, signal);

    this.translationCache.set(cacheKey, result);
    this.saveTranslationCache();
    this.updateCurrentTranslationData(provider, targetLanguageCode, result);

    return result;
  }

  /**
   * Resolves one dictionary (provider, targetLanguageCode) cell (SA2).
   * `/definitions` takes a single `lang` (the word's OWN language,
   * `sourceLanguageCode`) and returns an entry's explanation in every
   * language the provider holds — `targetLanguageCode` here selects which
   * explanation language is rendered, not a request parameter (see
   * `LookupKindSettings`' doc comment). Never feeds `currentTranslationData`
   * (save-to-dictionary stays scoped to the primary machine-translation cell,
   * unchanged by this kind's existence).
   */
  public async translateDictionaryCell(
    text: string,
    provider: string,
    targetLanguageCode: string,
    signal?: AbortSignal,
  ): Promise<TranslationCellResult> {
    const normalizedText = text.trim();
    const sourceLanguageCode = state.settings.sourceLanguageCode;

    if (!normalizedText) {
      return { provider, targetLanguageCode, sourceLanguageCode, originalText: text, candidates: [], isFallback: false };
    }

    const cacheKey = `dict_${normalizedText}_${sourceLanguageCode}_${targetLanguageCode}_${provider}`;
    const cached = this.translationCache.get(cacheKey);
    if (cached) return cached;

    const result = await this.resolveDictionaryCell(normalizedText, text, provider, sourceLanguageCode, targetLanguageCode, signal);

    this.translationCache.set(cacheKey, result);
    this.saveTranslationCache();

    return result;
  }

  /** `[pos gender]` → buildGloss's own `[pos] · sense` idiom (SA4/SA-16). */
  private static dictionaryGloss(pos?: string, gender?: string): string | undefined {
    const label = [pos, gender].filter(Boolean).join(" ");
    return label ? `[${label}]` : undefined;
  }

  // One `/definitions` candidate group (entry/pos/gender/definitions) becomes
  // one SmiaCandidate PER explanation pill in the requested language — the
  // same "several candidates stack as sub-chips" presentation machine
  // translation already uses, reused rather than inventing a second one. A
  // group with nothing to say in this language contributes no candidate.
  private static definitionCandidatesFor(
    candidates: SmiaDefinitionCandidate[],
    targetLanguageCode: string,
  ): SmiaCandidate[] {
    const gloss = (c: SmiaDefinitionCandidate) => TranslationCore.dictionaryGloss(c.pos, c.gender);
    return candidates.flatMap((candidate) => {
      const pills = candidate.definitions.flatMap((item) => item.definition?.[targetLanguageCode] ?? []);
      return pills.map((text) => ({ text, context: gloss(candidate) }));
    });
  }

  private async resolveDictionaryCell(
    normalizedText: string,
    originalText: string,
    provider: string,
    sourceLanguageCode: string,
    targetLanguageCode: string,
    signal?: AbortSignal,
  ): Promise<TranslationCellResult> {
    try {
      const result = await this.smiaClient.lookupDefinitions({
        query: normalizedText,
        lang: toSmiaLanguageCode(sourceLanguageCode),
        provider,
        signal,
      });

      return {
        provider,
        targetLanguageCode,
        sourceLanguageCode,
        originalText,
        candidates: TranslationCore.definitionCandidatesFor(result.candidates, targetLanguageCode),
        isFallback: false,
      };
    } catch (error) {
      if ((error as Error)?.name === "AbortError") {
        throw error;
      }

      if (error instanceof SmiaNotConfiguredError) {
        return {
          provider, targetLanguageCode, sourceLanguageCode, originalText,
          candidates: [], isFallback: false, notConfigured: true,
        };
      }

      // Unlike machine translation, the dictionary kind has no local
      // fallback translator to collapse onto — a transport failure is
      // reported as an error cell, same as any other failure (SA2's design
      // note: no equivalent of the google-fallback exists here).
      return {
        provider, targetLanguageCode, sourceLanguageCode, originalText,
        candidates: [], isFallback: false,
        errorMessage: error instanceof SmiaTransportError
          ? "smia unreachable"
          : (error as Error)?.message ?? "lookup failed",
      };
    }
  }

  private async resolveCell(
    normalizedText: string,
    originalText: string,
    provider: string,
    sourceLanguageCode: string,
    targetLanguageCode: string,
    signal?: AbortSignal,
  ): Promise<TranslationCellResult> {
    try {
      // The extension's own catalog/cache/UI speak the operator-facing
      // code (e.g. "no", inherited from Google's public API's own list);
      // smia is strict about its own convention (e.g. "nb" for Norwegian
      // Bokmål — every provider rejects "no" outright). This is the one
      // point that gap gets closed, right at the wire call (D7).
      const smiaResult = await this.smiaClient.translate({
        text: normalizedText,
        from: toSmiaLanguageCode(sourceLanguageCode),
        to: toSmiaLanguageCode(targetLanguageCode),
        provider,
        signal,
      });

      // A successful response with zero candidates is information about
      // the provider (e.g. dict.cc has no entry) — it is NOT a transport
      // failure, so it must never fall through to the Google fallback
      // below (D5/task 7.4).
      return {
        provider,
        targetLanguageCode,
        sourceLanguageCode,
        originalText,
        candidates: smiaResult.candidates,
        isFallback: false,
      };
    } catch (error) {
      if ((error as Error)?.name === "AbortError") {
        throw error;
      }

      if (error instanceof SmiaNotConfiguredError) {
        return {
          provider, targetLanguageCode, sourceLanguageCode, originalText,
          candidates: [], isFallback: false, notConfigured: true,
        };
      }

      if (error instanceof SmiaTransportError) {
        return this.resolveFallback(originalText, normalizedText, provider, sourceLanguageCode, targetLanguageCode, signal);
      }

      return {
        provider, targetLanguageCode, sourceLanguageCode, originalText,
        candidates: [], isFallback: false,
        errorMessage: (error as Error)?.message ?? "translation failed",
      };
    }
  }

  private async resolveFallback(
    originalText: string,
    normalizedText: string,
    provider: string,
    sourceLanguageCode: string,
    targetLanguageCode: string,
    signal?: AbortSignal,
  ): Promise<TranslationCellResult> {
    try {
      const googleResult = await this.googleFallback.translate(normalizedText, sourceLanguageCode, targetLanguageCode, signal);
      return {
        provider,
        targetLanguageCode,
        sourceLanguageCode: googleResult.detectedLanguageCode || sourceLanguageCode,
        originalText,
        candidates: googleResult.translatedText ? [{ text: googleResult.translatedText }] : [],
        isFallback: true,
      };
    } catch (fallbackError) {
      if ((fallbackError as Error)?.name === "AbortError") {
        throw fallbackError;
      }
      return {
        provider, targetLanguageCode, sourceLanguageCode, originalText,
        candidates: [], isFallback: false,
        errorMessage: (fallbackError as Error)?.message ?? "translation failed",
      };
    }
  }

  // Keeps save-to-dictionary (Shift+click) working against one
  // representative cell: the first configured provider's result for the
  // primary target language (state.settings.targetLanguageCode). It predates
  // the matrix and only ever acted on one translation. The copy-original and
  // copy-translation actions that used to share this cell were deleted with
  // `leftClickAction` (sizing-and-surface-fixes D5).
  private updateCurrentTranslationData(provider: string, targetLanguageCode: string, result: TranslationCellResult): void {
    const isPrimaryCell = provider === this.providers[0] && targetLanguageCode === state.settings.machineTranslation.targetLanguages[0];
    if (!isPrimaryCell) return;

    this.currentTranslationData = {
      originalText: result.originalText,
      sourceLanguageCode: result.sourceLanguageCode,
      targetLanguageCode: result.targetLanguageCode,
      translatedText: result.candidates.map((c) => c.text).join(" / "),
      translatorName: result.isFallback ? `${provider} (fallback: google)` : provider,
    };
  }
}
