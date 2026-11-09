## Why

This repo is a fork of an upstream SaaS-backed extension, and it still
carries that shape: a Google-OAuth identity flow, a hosted translation API,
an AnkiWeb sync path, and three store manifests. None of it serves what this
extension is now for — being the **capture client** of the tun ecosystem.

Worse, much of it is dead *and* broken, which makes the codebase actively
misleading about how it works:

- `HtApiTranslator` exists but is **not registered** in `TranslatorFactory`
  (only `google`/`bing` are), and depends on `__API_URL__`, which comes from
  `process.env.API_URL` — a variable `.env.example` does not define.
- The entire OAuth stack is unreachable: `background/services/tokenService.ts`
  reads `manifest.oauth2!.client_id`, but **none of the three manifests
  declare `oauth2`, and none declare the `identity` permission**.
  `restoreToken()` would null-deref if anything ever called it.
- `AnkiService` + `ankiBackgroundService` + the Sync page (~780 lines) are the
  *old answer to the question stabbur now answers*: where does a saved word
  go. Two live destinations for one gesture means content authored in two
  places that never reconcile.
- `CLAUDE.md` documents a `TranslatorFactory.create(key, settings?)` signature
  that takes one argument in reality, and a storage layout claiming the saved
  dictionary lives in `chrome.storage.sync` when it is actually
  `savedTranslations` in `local`.

Meanwhile the ecosystem has moved past this repo. `smia` now owns translation
providers — including `google` and `bing` **ported out of this very
repository** (D70) — plus `deepl`, `dictcc_api`, and `dictcc_static`, each
returning candidate lists rather than one flat string. And `stabbur` owns
notes and captures. This extension should call both and own neither.

One capability in particular only this extension can supply: stabbur's
server-side YouTube audio clipping is **known-blocked** (its
`manual-link-audio-capture` spec records repeated failures against YouTube's
bot checks). A browser extension sits inside the authenticated session with
audio already decoding. Tab audio capture here is not a convenience — it is
the unblock for something that failed server-side.

## What Changes

This is one change in three phases. Phases 1–2 depend on nothing new;
phase 3 depends on stabbur's `captures-provenance-and-promote`.

### Phase 1 — Decommission

- **Delete the hosted-API and identity stacks entirely**: `htApi/`,
  `content/services/tokenService.ts`, `background/services/tokenService.ts`,
  `common/types/token.ts`, and the popup's `LoginPage`, `AuthGuard`,
  `AuthProvider`, `useUserSession`, `idToken.ts`, `shared/api/htApi.ts`,
  `shared/types/google.ts`.
- **Delete AnkiWeb sync**: `AnkiService.ts`, `ankiBackgroundService.ts`, the
  `SyncPage`, the `ankiAddCard` message path, and the `ankiSettings` read in
  `tooltipService.saveTranslationToDictionary`.
- **Delete the local `bing` translator.** It survives as a *smia* provider if
  ever wanted, so nothing is lost.
- **Chrome only.** `manifest.firefox.json`, `manifest.edge.json`, their
  `setup:`/`release:`/`stage:` scripts, the AMO listing script, the source-archive
  script, and the store assets go. This extension is private and unpublished.
- **Fix the re-initialization leak.** `content.ts:49` re-runs `main()` on every
  settings change, constructing a fresh `MutationObserverService` /
  `TooltipService` / `SubtitleCore` without tearing down the previous one, so
  observers and listeners accumulate per settings edit. Everything this change
  adds makes that worse, so it is fixed first.
- **Correct `CLAUDE.md`** where it is wrong (the factory signature, the storage
  layout) and where it is now stale (the status table, the PRD goals).

### Phase 2 — Translation through smia

- **`smia` becomes the translation source**, called directly at
  `/smia/translations` with its own bearer token. It is already exposed and
  token-gated by Caddy (`mjolnir/caddy/Caddyfile:184`) and already sets a
  permissive CORS policy, so no server change is required.
- **Both base URL and tokens are typed into the extension's settings** — one
  host, two path prefixes (`/smia`, `/stabbur`), two tokens. Nothing is baked
  into the build; `__API_URL__` goes away with phase 1.
- **The operator picks an ordered list of smia providers and an ordered list
  of target languages**, and the tooltip renders **every combination** as a
  matrix. Expected working size is 2 providers × 2 languages.
- **Each cell renders progressively** as its own request resolves — never a
  single `Promise.all` — and all in-flight requests abort on pointer-leave.
- **The local Google translator is kept as a transport-failure fallback
  only.** Not on an empty result: an empty answer from dict.cc is
  information, and silently substituting Google would hide it — the same
  reasoning D70 used to remove fallback chains from smia itself.
- **No prefetching.** Translation is triggered by hover, not by cue change.
- **Source language becomes a fixed setting.** smia's `/translations` requires
  `from` and has no `auto`, so auto-detection goes. Codes are mapped at one
  point: smia speaks `nb`, stabbur notes use `no`.
- **Settings migration 5**, using the existing `SettingsMigrationsService`:
  `translator: "google" | "bing"` is replaced by ordered `providers[]` and
  `targetLanguages[]`.

### Phase 3 — Capture to stabbur

- **Quick manual note**: open the popup with nothing selected, type a word,
  optionally translate it, save. Posts `POST /stabbur/api/notes` with
  `origin=manual`. **This needs no stabbur change** — it works against the
  API as it stands today.
- **Text capture**: select text on any page and send it as a capture, carrying
  the URL, page title, and surrounding context. On YouTube it additionally
  carries the video id and cue timecode — as provenance only. Per the
  operator's decision, a timecode never implies audio.
- **Tab audio capture** (Chrome-only by construction): record the page's audio
  into a rolling buffer so a sentence can be kept *after* it is heard, upload
  via `POST /stabbur/blobs`, and either create a capture from it or leave it
  for a note to claim later.
- **An offline outbox.** A failed send is queued and retried, never lost.
  Text entries extend the existing `savedTranslations` store in
  `chrome.storage.local`; audio entries live in **IndexedDB**, because
  `chrome.storage` is the wrong place for megabytes of recording.
- **Captures carry a client-generated id** so a flush whose response was lost
  can be retried without minting duplicate notes.

## Capabilities

### Added Capabilities

- `smia-translation`: the provider × language fan-out, its ordering,
  progressive rendering, abort semantics, the transport-failure fallback, and
  the local cache. Replaces what the deleted `TranslatorFactory`/single-translator
  model expressed.
- `stabbur-capture`: the manual quick-note path, text capture with
  provenance, tab audio capture, and the offline outbox with idempotent flush.
- `backend-configuration`: the base URL and per-service tokens, how they are
  entered, and where they are stored (never `chrome.storage.sync`).

### Removed Capabilities

- `hosted-translation-api`: the upstream `__API_URL__` backend and its
  Google-OAuth identity flow.
- `ankiweb-sync`: the AnkiWeb destination.
- `cross-browser-packaging`: Firefox and Edge manifests, store release
  tooling, and store assets.

## Impact

- **Deleted**: ~1,500 lines across the identity, hosted-API, Anki, and
  packaging surfaces. Larger than what this change adds.
- **`extension/src/content/core/translationCore.ts`**: holds a *list* of
  providers and returns a *list* of results. The cache key currently embeds a
  single `this.translator.key`; it becomes per-(provider, language) and the
  `storage.local` LRU is kept.
- **`extension/src/content/services/tooltipService.ts`**: the 441-line
  single-result tooltip becomes a progressively-filled matrix. Largest single
  file touched.
- **New**: a stabbur client, a smia client, an outbox with two backing stores,
  an offscreen-document audio recorder, a page-selection path (there is
  **none** today — selection currently means subtitle word spans only), and
  popup pages for quick-note and outbox state.
- **Manifest**: `offscreen` and `tabCapture` added; `oauth2` and `identity`
  were never there. Permissions are unconstrained — the extension is private.
- **Kept**: the YouTube/Netflix/Cineby site adapters, the Debug page, the
  rolling LRU cache, multi-target languages, `autoPause` (which is what makes
  a non-prefetched network hover tolerable).
- **Blocked on** stabbur's `captures-provenance-and-promote` for phase 3 only.
- **Explicitly not in scope**: rebasing onto upstream. The fork is ~8.5 months
  behind (newest upstream commit 2026-02-28) and has no `upstream` remote
  configured. Deliberately deferred — and note that deleting first makes a
  later rebase harder, since every upstream commit touching the deleted files
  becomes a conflict to re-adjudicate.
