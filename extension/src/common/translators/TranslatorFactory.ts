import { GoogleTranslator } from "./google/google.ts";
import { BaseTranslator } from "./baseTranslator.ts";

const TRANSLATORS = {
  google: GoogleTranslator,
} as const;

export class TranslatorFactory {
  static create(translatorKey: string): BaseTranslator {
    const TranslatorClass = TRANSLATORS[translatorKey as keyof typeof TRANSLATORS];

    if (!TranslatorClass) {
      throw new Error(`Unknown translator: ${translatorKey}`);
    }

    return new TranslatorClass();
  }
}