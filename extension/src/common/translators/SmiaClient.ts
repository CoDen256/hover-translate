import { BackendConfigService } from "../services/backendConfigService.ts";
import { SmiaNotConfiguredError, SmiaTransportError, SmiaTranslationResult } from "../types/smia.ts";

interface TranslateParams {
  text: string;
  from: string;
  to: string;
  provider: string;
  signal?: AbortSignal;
}

export class SmiaClient {
  constructor(
    private readonly backendConfigService: BackendConfigService = new BackendConfigService(),
  ) {}

  public async translate({ text, from, to, provider, signal }: TranslateParams): Promise<SmiaTranslationResult> {
    const config = await this.backendConfigService.get();
    if (!this.backendConfigService.isConfigured(config)) {
      throw new SmiaNotConfiguredError();
    }

    const url = `${this.backendConfigService.smiaBaseUrl(config)}/translations`;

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
        body: JSON.stringify({ text, from, to, provider }),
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
      const body = await response.json().catch(() => ({}));
      throw new Error(body?.error ?? `smia request failed with status ${response.status}`);
    }

    const data = await response.json();
    return data as SmiaTranslationResult;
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
