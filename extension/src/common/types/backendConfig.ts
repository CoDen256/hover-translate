/**
 * How this extension reaches the tun ecosystem.
 *
 * ONE host, ONE credential (tun's `unified-auth` change). Everything the
 * extension talks to is behind a single gateway on a single origin, routed by
 * path prefix — `<host>/smia/...` and `<host>/stabbur/...`. There is no
 * per-service host and no per-service token any more.
 *
 * The credential is the OPERATOR credential, and the operator plane is gated
 * in the gateway itself with HTTP Basic auth, username fixed to `operator`
 * (tun/grind/caddy/Caddyfile — `basic_auth { operator <bcrypt> }`; the hash is
 * derived from `OPERATOR_TOKEN` at container start by tun/grind/entrypoint.sh).
 * So the wire header is `Authorization: Basic base64("operator:" + token)`,
 * NOT `Bearer`. Bearer was the pre-unified-auth per-service scheme and stops
 * being accepted.
 *
 * ORDERING, and it matters: this is coordinated with tun's `unified-auth`
 * section 3 (operator plane → `basic_auth`). Until that lands, `/smia/*` and
 * `/stabbur/*` are NOT gated in the gateway — they are proxied straight
 * through and each service's own Flask middleware still checks `Bearer`. So
 * this version of the extension talks to the post-section-3 gateway, and the
 * previous version talks to the pre-section-3 one. Do not install this against
 * a gateway whose `/smia/*` and `/stabbur/*` blocks carry no `basic_auth`
 * directive, or every request 401s on the service's own check.
 */
export interface BackendConfig {
  host: string;
  operatorToken: string;
}

/**
 * The pre-`unified-auth` stored shape: two raw per-service bearer tokens.
 *
 * Read for MIGRATION ONLY — `BackendConfigService.get()` folds whichever of
 * these is present into `operatorToken` and rewrites the record. Never write
 * these keys again. Kept as a type rather than deleted so the migration is
 * typed instead of a cast at the one place that matters.
 */
export interface LegacyBackendConfig {
  smiaToken?: string;
  stabburToken?: string;
}

export type StoredBackendConfig = Partial<BackendConfig> & LegacyBackendConfig;
