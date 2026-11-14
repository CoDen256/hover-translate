import { StorageService } from "./storageService.ts";
import { BackendConfig, StoredBackendConfig } from "../types/backendConfig.ts";

const BACKEND_CONFIG_KEY = "backendConfig";

/**
 * The gateway's `basic_auth` block hardcodes this username
 * (tun/grind/caddy/Caddyfile). It is not configurable and must not become a
 * setting — there is exactly one operator.
 */
export const OPERATOR_USERNAME = "operator";

export class BackendConfigService {
  constructor(
    private readonly storageService: StorageService = new StorageService(),
  ) {}

  /**
   * Reads the config, migrating the pre-`unified-auth` two-token shape in
   * place the first time it is seen.
   *
   * The migration runs HERE rather than in a one-shot background hook because
   * three independent contexts (content script, service worker, popup) read
   * this record, and any of them can be the first to run after an update. It
   * is idempotent and only writes when it actually changed something.
   */
  public async get(): Promise<BackendConfig | null> {
    const stored = await this.storageService.get<StoredBackendConfig>(BACKEND_CONFIG_KEY, "local");
    if (!stored) {
      return null;
    }

    const migrated = this.migrate(stored);
    if (migrated) {
      await this.set(migrated);
      return migrated;
    }

    return { host: stored.host ?? "", operatorToken: stored.operatorToken ?? "" };
  }

  /** Writes the current shape only — the legacy token keys are not carried forward. */
  public async set(config: BackendConfig): Promise<void> {
    return this.storageService.set<BackendConfig>(
      BACKEND_CONFIG_KEY,
      { host: config.host, operatorToken: config.operatorToken },
      "local",
    );
  }

  /**
   * `null` when nothing needs changing, otherwise the record to persist.
   *
   * The two legacy tokens held the SAME value in practice (tun's
   * `unified-auth` proposal: "extension — bearer — smia AND stabbur, holds
   * BOTH raw tokens"), but they were separate fields and could diverge. Prefer
   * smia's, fall back to stabbur's: either one is a better starting point for
   * the operator than an empty field, and the value is re-verifiable with the
   * settings page's Test connection button.
   */
  private migrate(stored: StoredBackendConfig): BackendConfig | null {
    if (stored.operatorToken !== undefined && stored.smiaToken === undefined && stored.stabburToken === undefined) {
      return null;
    }

    return {
      host: stored.host ?? "",
      operatorToken: stored.operatorToken || stored.smiaToken || stored.stabburToken || "",
    };
  }

  public isConfigured(config: BackendConfig | null): config is BackendConfig {
    return !!config?.host && !!config.operatorToken;
  }

  /**
   * `Authorization` header value for any operator-plane request.
   *
   * Basic, not Bearer: the operator plane is gated by Caddy's `basic_auth`
   * directive, which only ever accepts `Basic`. `btoa` is Latin-1 only and
   * throws on anything outside it, so the credential is UTF-8 encoded first —
   * a non-ASCII character in a pasted token would otherwise be an exception
   * thrown from inside a fetch helper rather than a clear failure.
   */
  public authorizationHeader(config: BackendConfig): string {
    const bytes = new TextEncoder().encode(`${OPERATOR_USERNAME}:${config.operatorToken}`);
    let latin1 = "";
    for (let i = 0; i < bytes.length; i += 1) {
      latin1 += String.fromCharCode(bytes[i]);
    }
    return `Basic ${btoa(latin1)}`;
  }

  /**
   * Both services live behind the same gateway origin, distinguished only by
   * path prefix. The gateway strips the prefix before proxying
   * (`handle_path /smia/*`), so the paths appended by the clients are the
   * service's own unprefixed routes.
   *
   * Note there is no `/ui` here and never was: this extension only ever calls
   * APIs. tun moving each service's browser UI from `/<service>/ui` to
   * `/<service>/` therefore changes nothing for the extension.
   */
  public smiaBaseUrl(config: BackendConfig): string {
    return `${config.host.replace(/\/+$/, "")}/smia`;
  }

  public stabburBaseUrl(config: BackendConfig): string {
    return `${config.host.replace(/\/+$/, "")}/stabbur`;
  }
}
