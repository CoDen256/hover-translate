import { BackendConfigService } from "../services/backendConfigService.ts";
import {
  SmiaDefinitionsResult,
  SmiaNotConfiguredError,
  SmiaProvidersResponse,
  SmiaTransportError,
  SmiaTranslationResult,
} from "../types/smia.ts";

interface TranslateParams {
  text: string;
  from: string;
  to: string;
  provider: string;
  signal?: AbortSignal;
}

interface LookupDefinitionsParams {
  query: string;
  // The language `query` is written in (smia default `nb`) — NOT a target
  // language. See LookupKindSettings' doc comment (settings.ts).
  lang: string;
  provider: string;
  signal?: AbortSignal;
}

export class SmiaClient {
  constructor(
    private readonly backendConfigService: BackendConfigService = new BackendConfigService(),
  ) {}

  /**
   * Shared by every smia POST: resolves config, runs the fetch, and maps
   * network/5xx failures onto `SmiaTransportError` (D5's fallback trigger)
   * and a non-OK response onto a plain `Error` carrying the service's own
   * message. `path` is the kind's route (`/translations`, `/definitions`).
   */
  private async post<T>(path: string, body: Record<string, unknown>, signal?: AbortSignal): Promise<T> {
    const config = await this.backendConfigService.get();
    if (!this.backendConfigService.isConfigured(config)) {
      throw new SmiaNotConfiguredError();
    }

    const url = `${this.backendConfigService.smiaBaseUrl(config)}${path}`;

    let response: Response;
    try {
      response = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          // Basic, not Bearer — the gateway's operator-plane `basic_auth`
          // block is what checks this now, and it accepts nothing else.
          "Authorization": this.backendConfigService.authorizationHeader(config),
        },
        body: JSON.stringify(body),
        signal,
      });
    } catch (error) {
      if ((error as Error)?.name === "AbortError") {
        throw error;
      }
      // Network-level failure (unreachable host, DNS, timeout) — a transport
      // failure per D5, the only case the caller should fall back on.
      throw new SmiaTransportError(`smia request failed: ${(error as Error)?.message ?? error}`, error);
    }

    if (response.status >= 500) {
      throw new SmiaTransportError(`smia returned ${response.status}`);
    }

    if (!response.ok) {
      const errorBody = await response.json().catch(() => ({}));
      throw new Error(errorBody?.error ?? `smia request failed with status ${response.status}`);
    }

    return (await response.json()) as T;
  }

  /**
   * `/translations` — machine translation, one unlabelled rendering per
   * provider (smia-api-realignment SA3). The field names on the wire are
   * smia's own (`query`/`lang_from`/`lang_to`); this method's own parameter
   * names are kept as `text`/`from`/`to` so every existing caller is
   * untouched.
   */
  public async translate({ text, from, to, provider, signal }: TranslateParams): Promise<SmiaTranslationResult> {
    return this.post<SmiaTranslationResult>(
      "/translations",
      { query: text, lang_from: from, lang_to: to, provider },
      signal,
    );
  }

  /**
   * `/definitions` — the dictionary lookup (SA2/SA3): `(entry, pos, gender)`
   * groups, each with sense items. Takes `lang` (the language `query` is
   * written in), never `lang_from`/`lang_to` — the service refuses those
   * outright on this kind.
   */
  public async lookupDefinitions({ query, lang, provider, signal }: LookupDefinitionsParams): Promise<SmiaDefinitionsResult> {
    return this.post<SmiaDefinitionsResult>("/definitions", { query, lang, provider }, signal);
  }

  /**
   * `GET /providers` — what the service actually has registered, per kind
   * (SA1). The one mechanism this entire change's provider-discovery side
   * rests on; `testConnection` below used to call this and throw the body
   * away.
   */
  public async getProviders(signal?: AbortSignal): Promise<SmiaProvidersResponse> {
    const config = await this.backendConfigService.get();
    if (!this.backendConfigService.isConfigured(config)) {
      throw new SmiaNotConfiguredError();
    }

    let response: Response;
    try {
      response = await fetch(`${this.backendConfigService.smiaBaseUrl(config)}/providers`, {
        headers: { "Authorization": this.backendConfigService.authorizationHeader(config) },
        signal,
      });
    } catch (error) {
      if ((error as Error)?.name === "AbortError") {
        throw error;
      }
      throw new SmiaTransportError(`smia request failed: ${(error as Error)?.message ?? error}`, error);
    }

    if (!response.ok) {
      throw new SmiaTransportError(`smia returned ${response.status}`);
    }

    return (await response.json()) as SmiaProvidersResponse;
  }

  public async testConnection(): Promise<{ ok: boolean; error?: string }> {
    const config = await this.backendConfigService.get();
    if (!this.backendConfigService.isConfigured(config)) {
      return { ok: false, error: "smia is not configured" };
    }

    try {
      const response = await fetch(`${this.backendConfigService.smiaBaseUrl(config)}/providers`, {
        headers: { "Authorization": this.backendConfigService.authorizationHeader(config) },
      });
      if (!response.ok) {
        return { ok: false, error: `smia returned ${response.status}` };
      }
      return { ok: true };
    } catch (error) {
      return { ok: false, error: (error as Error)?.message ?? "request failed" };
    }
  }
}
