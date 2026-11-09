export interface SmiaCandidate {
  text: string;
  context?: string;
}

export interface SmiaTranslationResult {
  provider: string;
  candidates: SmiaCandidate[];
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
