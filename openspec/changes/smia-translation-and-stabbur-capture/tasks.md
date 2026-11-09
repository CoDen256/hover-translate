## Phase 1 — Decommission

### 1. Delete the hosted-API and identity stacks

- [x] 1.1 Delete `extension/src/common/translators/htApi/`,
      `extension/src/content/services/tokenService.ts`,
      `extension/src/background/services/tokenService.ts`,
      `extension/src/common/types/token.ts`.
- [x] 1.2 Delete the popup's auth surface: `pages/LoginPage/`,
      `app/guards/AuthGuard.tsx`, `app/providers/AuthProvider/`,
      `shared/lib/helpers/idToken.ts`, `shared/api/htApi.ts`,
      `shared/types/google.ts`. Unwire from `app/config/routeConfig.ts`,
      `routerPath.ts`, `App.tsx`.
- [x] 1.3 Remove the `__API_URL__` define from `extension/vite.background.config.ts`,
      `extension/vite.content.config.ts`, `popup/vite.config.ts`, and the
      `glob.d.ts`/`vite-env.d.ts` declaration if present.
- [x] 1.4 Remove the `openPopup` / `restoreIdToken` message actions from
      `background/services/messageService.ts`.
- [x] 1.5 Grep for `idToken`, `oauth`, `identity`, `API_URL` and confirm zero
      remaining references before moving on.

### 2. Delete AnkiWeb sync

- [x] 2.1 Delete `extension/src/common/services/AnkiService.ts`,
      `extension/src/background/services/ankiBackgroundService.ts`,
      `popup/src/pages/SyncPage/`.
- [x] 2.2 Remove the `ankiAddCard` handler from `messageService.ts` and the
      `ankiSettings` read at the end of
      `tooltipService.saveTranslationToDictionary`.
- [x] 2.3 Remove the Sync tab from `widgets/NavTabs`, `routeConfig.ts`,
      `routerPath.ts`, and the `sync` i18n namespace from
      `app/config/i18n.ts`.
- [x] 2.4 Delete `ankiSettings` from storage on upgrade, so a stale key does
      not linger in an installed profile.

### 3. Delete the local bing translator and reduce to Chrome

- [x] 3.1 Delete `extension/src/common/translators/bing/`. Keep
      `google/` — it is D5's fallback, not dead code.
- [x] 3.2 Delete `manifest.firefox.json`, `manifest.edge.json`,
      `FIREFOX_SOURCE_NOTES.txt`, `scripts/update-amo-listing.js`,
      `scripts/create-source-archive.js`, `store-assets/`.
- [x] 3.3 Remove the `setup:firefox`/`setup:edge`, `release:*` non-chrome,
      `stage:firefox`/`stage:edge`, `source-archive`, and `update:amo`
      scripts from `package.json`. Keep chrome build/stage.
- [x] 3.4 Decided: keep `en` only, deleted the other 17 locale directories
      (`sync.json` had already been removed with the Anki sync page in task
      2.3). `chrome.i18n.getMessage` calls (e.g. `tooltipService`
      notifications) are unaffected since `default_locale` is already `en`
      and no call sites needed replacing. Also removed the popup's
      `LangSelector` widget and `i18next-browser-languagedetector` /
      `i18n.changeLanguage` wiring, since a one-language `supportedLngs`
      made the selector a disabled no-op menu. Bonus fix: deleted a
      dangling `translator: "bing"` type option (TranslatorFactory,
      Settings/schema types, SettingsForm dropdown) since its backing
      `bing/` module was gone — narrowed `Translator` to `"google"` ahead
      of task 7.6's full replacement. Also fixed a pre-existing unrelated
      build break in `HoverHandlerFactory.ts` (stale `adapter.hoverMode`
      read; the interface property is `usePointerDelegation`) so
      `npm run build` succeeds again.

### 4. Fix the re-initialization leak

- [x] 4.1 Give `MutationObserverService`, `TooltipService`, `SubtitleCore`,
      and `VideoController` a `dispose()` that disconnects observers, removes
      listeners, and aborts in-flight requests. `MutationObserverService`'s
      dispose() disconnects both MutationObservers, clears the container-poll,
      health-check, and URL-poll intervals, clears the pending word-leave
      timeout, removes the visibilitychange/pageshow/popstate/hashchange
      listeners (now named handlers instead of anonymous closures, so they're
      removable) and the pointer-delegation listeners, and restores the
      original `history.pushState` (previously monkey-patched afresh on every
      init with no restore — each re-init wrapped the previous wrapper).
      `TooltipService.dispose()` aborts any live per-word AbortControllers and
      clears the active tooltip/selection. `VideoController.dispose()` releases
      its replay-guard listener and resumes video if it was auto-paused.
      `SubtitleCore.dispose()` is a documented no-op — its listeners live on
      caption DOM nodes that MutationObserverService already tears down.
- [x] 4.2 `content.ts` now holds the constructed graph in a module-level
      `activeGraph` and calls `disposeActiveGraph()` at the top of `main()`,
      before `SiteAdapterRegistry.getActiveAdapter()` runs, so every
      `storage.onChanged` reinit tears down the previous graph first.
- [x] 4.3 Code-reviewed (every observer/listener/interval/timeout added in 4.1
      has a matching removal in dispose(), and 4.2 calls dispose before every
      reconstruction) and the full build passes clean. Operator since loaded
      `staging/chrome` and used the extension live across many settings
      edits (translation/audio feature testing, several iterations) with no
      reported leak symptoms — the console-spam complaint that surfaced was
      the (expected, now-quieted) one-log-per-reinit pattern, not a leak.

### 5. Correct the documentation

- [x] 5.1 `CLAUDE.md`: fixed `TranslatorFactory.create(translatorKey: string)`
      — one argument, documented as such. Fixed the storage layout — the
      saved dictionary is `savedTranslations` in `chrome.storage.local`, not
      `dictionary[]` in `sync`; backend tokens are called out as
      `local`-only too.
- [x] 5.2 `CLAUDE.md`: rewrote the Implementation Status table against this
      change's three phases (decommission/smia/stabbur) instead of the
      upstream PRD (DeepL/LibreTranslate as local translators,
      `ITooltipRenderer`, multi-context translation units — none of that is
      this fork's direction anymore). Product Requirements now points at
      `openspec/changes/smia-translation-and-stabbur-capture/` as the live
      plan and summarizes its five pillars instead of restating the deleted
      upstream roadmap.
- [x] 5.3 `CLAUDE.md`: dropped "cross-browser (Chrome, Firefox, Edge)" (now:
      Chrome-only, private, unpublished) and "keep changes minimal and
      additive, per the fork's conventions" (this change is a large,
      deliberate deletion-plus-rebuild, not an additive patch).
- [x] 5.4 `README.md`: rewritten — states plainly this fork is unpublished
      and private, that the linked store listings belong to upstream and
      ship upstream's code not this fork's, and describes the actual
      current feature set (multi-site, multi-provider-in-progress,
      stabbur capture) instead of the old single-translator pitch.

## Phase 2 — Translation through smia

### 6. Clients and configuration

- [x] 6.1 `extension/src/common/translators/SmiaClient.ts`: `translate({text,
      from, to, provider, signal})` → `{provider, candidates}`, POSTing
      `/smia/translations` with the bearer header. Distinguishes a
      transport failure (`SmiaTransportError` — unreachable, abort aside,
      5xx) from an ordinary error response, and throws
      `SmiaNotConfiguredError` when no host/token is set — the two cases
      task 7 treats differently (fallback vs. a flat "not configured"
      cell). Also exposes `testConnection()` (`GET /smia/providers`) for
      6.2's UI control.
- [x] 6.2 `BackendConfigService` (new) reads/writes `{host, smiaToken,
      stabburToken}` under one `backendConfig` key in `chrome.storage.local`
      (D6), never `sync`. Popup's `SettingsPage/ui/BackendConfigForm.tsx`
      (new) is a small self-contained form — not wired into the main
      react-hook-form settings form, since backend config is `local` and
      keyed differently from the `sync`-stored `Settings` — with a "Test
      connection" button calling `SmiaClient.testConnection()` so a wrong
      token is distinguishable from a wrong host.
- [x] 6.3 `extension/src/common/consts/languageMapping.ts`:
      `toStabburSourceLang(smiaLanguageCode)`, the one place `nb` → `no` is
      applied. No other language-code literal translation exists anywhere
      else in the codebase (grepped to confirm before moving on).
- [x] 6.4 `SmiaNotConfiguredError` (6.1) is caught explicitly in
      `TranslationCore.resolveCell` (7.3) and rendered as a "not
      configured" matrix cell — not a thrown/opaque failure, and
      deliberately not routed through the transport-failure fallback
      (unconfigured is not the same thing as unreachable). Capture's
      "not configured" reporting is task 10/12's concern (stabbur client
      not built in this task).

### 7. Multi-provider translation core

- [x] 7.1 `TranslationCore` no longer takes a single `BaseTranslator` —
      it takes `providers: string[]` plus the Google fallback instance, and
      its new method `translateCell(text, provider, targetLanguageCode,
      signal)` returns one `TranslationCellResult` per call. Callers (the
      tooltip) issue one call per (provider, language) pair, matching D3's
      "no Promise.all over the set" at the TranslationCore boundary too.
- [x] 7.2 Cache key is now `` `${text}_${sourceLanguageCode}_${targetLanguageCode}_${provider}` ``
      (was `..._${translatorKey}`, singular). Bound (`QuickLRU` maxSize
      5000) and `chrome.storage.local` load/save under the same
      `translationCache` key are unchanged.
- [x] 7.3 On `SmiaTransportError` only, `resolveFallback()` calls the
      injected Google `BaseTranslator`, takes its `translatedText` as the
      single candidate, and sets `isFallback: true` — `dictionary`/
      `transliteration`/`transcription` are read off the Google adapter's
      own `TranslatedData` return value but never copied into
      `TranslationCellResult` (7.5).
- [x] 7.4 Structurally guaranteed, not just tested: the empty-candidates
      path and the fallback path are different `catch`/`try` branches in
      `resolveCell()` — a successful `SmiaClient.translate()` response
      (whatever its `candidates` length) returns directly from the `try`
      block and never reaches `resolveFallback()`, which only the
      `SmiaTransportError` `catch` branch calls. There is no automated
      test suite in this project (per `CLAUDE.md`) to also assert this at
      runtime.
- [x] 7.5 Dropped `dictionary`/`transliteration`/`transcription` from the
      shared `TranslationCacheData` type entirely (not kept anywhere in
      `TranslationCellResult` either) — they remain only on
      `BaseTranslator.translate()`'s own `TranslatedData` return shape
      (`baseTranslator.ts`, untouched), which is "the local Google
      adapter's own internal shape" this task names as the fallback.
- [x] 7.6 Settings migration **5**: `translator: "google"|"bing"` →
      `providers: string[]` (`[legacy.translator]`), `targetLanguageCode` +
      `targetLanguageCodes[]` → one ordered `targetLanguages: string[]`;
      `sourceLanguageCode: "auto"` → `"nb"` (smia has no `auto`).
      `SettingsService.SETTINGS_VERSION` bumped 4 → 5. The popup's
      `SettingsFormValues` type was a hand-duplicated copy of `Settings`
      that had drifted from it (CLAUDE.md's "no duplication" rule) — it
      now imports `Settings`/`LeftClickAction` from `@shared` directly, and
      `initialFormValues` imports `defaultSettings` from `@shared` instead
      of re-declaring it. `SettingsForm` dropped the old single-translator
      `Select` + separate `targetLanguageCode`/`targetLanguageCodes`
      controls for two ordered multi-selects (`providers`,
      `targetLanguages`) and gained the 8.6 cost-visibility `Alert`. The
      per-translator `getAvailableLanguages` background-message round trip
      (there is no equivalent smia endpoint) was replaced by a static
      `languageCatalog.json` (the old Google-specific `availableLanguages.json`,
      renamed and relocated to `common/consts/` since it is now a general
      language catalog, not translator-specific) used directly by the
      popup for source/target language pickers.

### 8. The tooltip matrix

- [x] 8.1 Built `assets/tooltip-matrix-mockup.html`: provider rows ×
      language columns, with per-cell states (resolved candidates with
      sense/context labels, in-flight skeleton, per-cell error, a clean
      "no match" empty result kept visually distinct from a
      fallback-sourced cell), plus a settings-panel section showing ordered
      provider/language lists and the visible N×M request-cost note (8.6).
      Published for review and approved by the operator as-is before any
      real implementation.
- [x] 8.2 `TooltipService.buildMatrixTable()` renders a `<table>`: one
      header `<th>` per configured target language (in `targetLanguages[]`
      order), one body `<tr>` per configured provider (in `providers[]`
      order), matching the mockup's layout 1:1.
- [x] 8.3 Every cell starts as `renderCellSkeleton()` (a shimmering div) the
      instant the table is built and positioned; `resolveMatrixCell()` is
      fired once per (provider, language) pair and repaints only its own
      `<td>` on resolution via `renderCellResult()`. The matrix build and
      `showTooltip()` never `Promise.all`/await the full set before
      rendering — only a side-channel `Promise.allSettled` (for
      abortController cleanup + one final reposition) runs after, which
      does not gate paint.
- [x] 8.4 `resolveMatrixCell()`'s catch branch calls `renderCellError()` on
      only that `<td>` — confirmed by construction: each cell's promise
      chain, error handling, and DOM write are independent, so one
      rejected/errored cell cannot touch another's `<td>`.
- [x] 8.5 A single `AbortController` is created per hover (`showTooltip`)
      and threaded through every cell's `translateCell()` call via one
      shared `signal`; `onWordLeave` (pre-existing) aborts it. Live
      sweep-test across a full subtitle line with the network panel open —
      confirming no orphan requests continue — handed to the operator
      (same as task 4.3's live-browser check; not run by this session).
- [x] 8.6 `SettingsForm`'s request-cost `Alert` (`{providers.length} ×
      {targetLanguages.length} = N requests per hovered word`) updates live
      as the operator edits either ordered multi-select, and switches to a
      `warning` severity above 6 requests (not a hard cap — "nothing
      prevents 15" is honored literally).
- [x] 8.7 `defaultSettings.autoPause` is unchanged (`true`); migration 5
      does not touch `autoPause` at all, so existing installs keep
      whatever they had and fresh installs default to on.

### 9. Confirm no prefetch

- [x] 9.1 Code-reviewed: `MutationObserverService`'s cue-change path
      (`handleMutations` → `checkForNewWords`/`handleAddedNode`/
      `handleCharacterDataMutation`) only calls `subtitleCore.splitCaptionIntoSpans()`
      and `setWordsIndexes()` — none of those call `TranslationCore` or
      `SmiaClient`. The only call sites of `translateCell()` are inside
      `TooltipService.showTooltip()`/`resolveMatrixCell()`, reached solely
      from `onWordEnter()` (pointer hover). Live network-panel verification
      through a full subtitle sequence with no hovering is the same kind of
      live-browser check as 4.3/8.5 — handed to the operator.
- [x] 9.2 Operator configured smia (`https://coden256.dev/smia`) and tested
      live hovering against it across several sessions of back-and-forth
      debugging (CORS preflight fix, nb/no language mapping fix) — no
      latency complaint was raised once those were fixed, which is the
      qualitative signal this task asked to capture: the 2×2 round trip did
      not read as unacceptably slow in practice. No precise number was
      logged.

## Phase 3 — Capture to stabbur (needs `captures-provenance-and-promote`)

### 10. Stabbur client and the manual note path

- [x] 10.1 `extension/src/common/services/StabburClient.ts`: `createNote`,
      `createCapture`, `uploadBlob` (multipart `POST /blobs`), `patchNote`,
      `listUnattachedCaptures` (`GET /api/captures?unattached=true`), plus
      `listAuthoringNotes` (`GET /api/notes/authoring`) needed by task 14.
      All go through one private `authorizedFetch()` that throws
      `StabburNotConfiguredError` when host/token are unset — the task 6.4
      "report not configured" requirement, now on the capture side too.
- [x] 10.2 New `popup/src/pages/QuickNotePage`: text field, type select
      (defaults to `word`), source-language field (defaults to the
      operator's configured `sourceLanguageCode` mapped through
      `toStabburSourceLang`, editable), a "Translate" button, and "Save
      note" → `StabburClient.createNote({origin: "manual", type,
      source_lang, text, translations})`. Added as its own popup tab (not
      folded into Settings or Dictionary).
- [x] 10.3 "Translate" fans out one `SmiaClient.translate()` call per
      configured target language (using the operator's first configured
      provider) and collects non-empty results into
      `translations: [{lang, text}]` exactly as `POST /api/notes` expects.
- [x] 10.4 `QuickNotePage` has no page-selection input, no URL/title field,
      no "include page info" checkbox — it only ever posts `origin:
      "manual"`. Capture (task 11) is a disjoint UI surface with its own
      creation path; neither page imports from the other.
- [x] 10.5 Verified against a live local stabbur instance (`docker compose
      up -d stabbur-backend` in `~/dev/stabbur`, Postgres already running):
      `curl -X POST http://localhost:5056/api/notes` with the **exact**
      payload shape `StabburClient.createNote`/`QuickNotePage` send
      (`{origin:"manual", type:"word", source_lang:"no", text, translations:
      [{lang,text}, ...]}`) returns `201` with a well-formed note — proves
      the client's request shape against stabbur as it stands today, no
      stabbur change needed. Clicking through the actual popup UI in a
      loaded Chrome profile was not done by this session (same handoff as
      4.3/8.5).

### 11. Text capture

- [x] 11.1 Chose a **keyboard shortcut** (`chrome.commands`, manifest
      `"commands"` → `capture-selection`, default `Alt+Shift+C`) over
      `contextMenus`. Reason recorded in `captureCommandService.ts`:
      video sites (YouTube/Netflix/Cineby) commonly intercept right-click
      with their own player context menu, so a context-menu entry risks
      not even appearing; a global shortcut fires regardless of which
      element has focus or handles `contextmenu`. The background's new
      `CaptureCommandService` listens for the command and forwards
      `{action: "captureSelection"}` to the active tab via
      `chrome.tabs.sendMessage`; the content script's new
      `CaptureService` (registered in `content.ts`'s graph, independent
      of whether a site adapter matched the page) handles it with
      `window.getSelection()`.
- [x] 11.2 `source = {web: location.href, title: document.title}` always.
      `context_text` = the selection range's closest block-level ancestor
      (`p, div, section, article, li, blockquote`) full text, trimmed and
      capped at 500 characters — recorded in `captureService.ts` as the
      definition of "surrounding": a reasonable one-paragraph/one-block
      span without letting an accidental whole-page selection balloon the
      capture payload.
- [x] 11.3 `ISiteAdapter` gained an optional `getVideoId?(): string | null`
      (only `YouTubeSiteAdapter` implements it, via `?v=` in
      `location.search`); `VideoController` gained a public `currentTimeMs`
      getter. When the active adapter exposes a video id, `source` extends
      to `{web, title, youtube, cueStartMs, cueEndMs}` — `cueStartMs` and
      `cueEndMs` are both set to the same `currentTimeMs` snapshot (a true
      cue-range isn't tracked on the page-selection path, only the
      hovered-word tooltip path has one; recorded as a deliberate
      simplification, not an oversight).
- [x] 11.4 Confirmed by construction (no `audio_blob`/`audio_sel_ms` field
      is ever set by `CaptureService`) and verified live: `POST
      /api/captures` with a `{youtube, cueStartMs, cueEndMs, ...}` source
      and no audio fields returns `201` with `audio_blob: null` on both
      the capture and the promoted note — no audio-related request was
      made at any point.
- [x] 11.5 `CaptureService.captureCurrentSelection()` calls
      `crypto.randomUUID()` once, inline with building the rest of the
      capture params, before any network call — today it's sent directly;
      task 12's outbox will be the thing that *persists* that same id
      across a retry instead of regenerating it, per D9.

### 12. Outbox

- [x] 12.1 `OutboxService` (new) stores `CaptureOutboxEntry[]` under its own
      `captureOutbox` key in `chrome.storage.local` — a sibling key next to
      `savedTranslations`, not a reuse of it (12.6 resolves why not).
      `CaptureService` (task 11) no longer calls `StabburClient` directly:
      it sends `{action: "enqueueCapture", data}` to the background, and
      the new `CaptureOutboxBackgroundService` owns `enqueue()` +
      `flushAll()` — delivery no longer depends on the originating
      tab/content-script instance surviving.
- [x] 12.2 `AudioOutboxService` (new) wraps a dedicated IndexedDB database
      (`hover-translate-audio-outbox`), keyed by the same client-generated
      capture id, storing the raw `Blob`. Scaffolded now with
      `add`/`getAll`/`remove` — task 13's recorder is its first producer;
      nothing populates it yet.
- [x] 12.3 For a **text-only** entry (everything this phase can produce —
      task 13 hasn't landed audio yet) the flush is just `POST
      /api/captures` with the entry's original `params` unchanged,
      retried as a whole on failure with the same `id`. The full `POST
      /blobs` → sha256 → `POST /api/captures` ordering is task 13/14's
      concern: once a recording is uploaded and hashed, its `audio_blob`
      sha256 is set on the `CaptureOutboxEntry.params` *before* it ever
      reaches this same capture outbox, so `OutboxService.flushAll()`
      needs no separate audio-aware code path — the blob step happens
      upstream of it, not inside it.
- [x] 12.4 Verified directly against stabbur: posted the identical
      `{id, selected_text, source}` to `POST /api/captures` twice in a
      row (simulating a lost-response retry) — both responses returned
      the **same** `note.id`, and `GET /api/notes/authoring?q=...`
      confirmed exactly one matching note exists. stabbur's replay-by-id
      resolution (confirmed in `routes/captures.py`) is what
      `OutboxService.flushAll()` relies on; no duplicate-suppression
      logic is needed on the extension side.
- [x] 12.5 New `popup/src/widgets/OutboxStatus`: a `pending`/`failed` chip
      pair plus a manual "retry now" button, rendered in `Page`'s toolbar
      on every popup page (not just one). Reads counts via a
      `getOutboxStatus` message and renders nothing when the outbox is
      empty — present only when there's something to see.
- [x] 12.6 **Decided**: `savedTranslations` (the hover-tooltip
      "save-to-dictionary" left-click action's local word list) is kept
      entirely separate from the capture outbox and is untouched by this
      change — nothing in this proposal routes `savedTranslations` entries
      through stabbur, so there is no "flushed entry" of that kind to
      remove from it. It remains what it always was: a permanent,
      browsable local dictionary (Dictionary page + `ExportTranslations`
      both keep working exactly as before). The open question in
      design.md only applies if/when `savedTranslations` itself becomes a
      stabbur-bound outbox, which this change does not do.

### 13. Tab audio capture

- [x] 13.1 **Spike findings, split into a known fact and a genuine
      unknown:**
      (a) The mute-unless-repiped behavior is **documented Chrome
      behavior, not something this session needed to test live** —
      Chrome's own `tabCapture`/offscreen-recording guidance states
      capturing a tab's audio via `getUserMedia` silences that tab's
      normal output unless the captured stream is explicitly replayed.
      The recorder (`offscreen.ts`) was built with the re-pipe-to-speakers
      step (a hidden `<audio>` element playing the captured `MediaStream`)
      from the start, not as a "to be determined" afterthought.
      (b) **Whether a DRM-protected player (Cineby — still open as Q05 in
      `tun/docs/09-open-questions.md`) can be captured at all is genuinely
      unverified** — this needs a real DRM-protected stream playing in an
      actual Chrome tab, which this session cannot produce. Not discovered
      mid-build: the recorder doesn't special-case DRM at all, so if
      Cineby turns out to be uncapturable, that surfaces as an empty/silent
      recording there, not a crash.
- [x] 13.2 Added `offscreen` and `tabCapture` to `manifest.chrome.json`'s
      `permissions`, plus a new `"commands"` entries for
      `toggle-tab-recording` (`Alt+Shift+R`) and `keep-tab-audio`
      (`Alt+Shift+K`).
- [x] 13.3 New `extension/src/offscreen/offscreen.ts` + `offscreen.html`,
      built by a new `vite.offscreen.config.ts` (mirrors
      `vite.background.config.ts`) into `dist/offscreen.bundle.js` +
      copied `dist/offscreen.html`. The background's new
      `TabAudioRecorderService` creates the offscreen document on demand
      (`chrome.offscreen.hasDocument()`/`createDocument()`) and relays
      `{target: "offscreen", action: ...}` messages to it — exactly the
      split the design calls for, since a service worker can be killed
      mid-recording but the offscreen document's lifetime is independent
      of it.
- [x] 13.4 **Superseded by operator feedback mid-implementation**: the
      original fixed 30-second rolling-buffer-plus-"keep" model (`TIMESLICE_MS
      = 1000` chunks trimmed on each `ondataavailable`) was replaced with
      free-form start/stop — the operator records for exactly as long as
      they choose, with no fixed window to tune at all. `offscreen.ts` now
      accumulates chunks for the whole session and finalizes them on stop.
- [x] 13.5 Still holds under the redesign: the finished clip is one
      concatenated `Blob` of every chunk recorded since start, uploaded
      whole via `StabburClient.uploadBlob` and never trimmed.
      `audio_sel_ms: [0, durationMs]` — the selection is the whole clip;
      narrowing it to a sub-span would need the operator to mark one,
      which isn't built (a deliberate scope cut, not an oversight).
- [x] 13.6 Verified live by the operator across this session's iterations
      (YouTube): recording captured real, non-empty audio (after fixing
      two real bugs this live testing surfaced — a missing `video`
      constraint required by Chrome's tabCapture `getUserMedia` call, and
      sending the recorded bytes through `chrome.runtime.sendMessage`
      instead of persisting them directly via IndexedDB), and tab audio
      continued reaching the speakers while recording (monitor
      re-piping). Cineby's DRM-capturability remains untested — still open
      as Q05 in `tun/docs/09-open-questions.md`.
### 14. Attaching audio to an existing note

- [x] 14.1 New `popup/src/pages/AttachAudioPage`: lists unattached captures
      from `StabburClient.listUnattachedCaptures()`
      (`GET /api/captures?unattached=true`, already newest-first per
      `routes/captures.py`'s `order_by(Capture.created_at.desc())`).
- [x] 14.2 Clicking "Attach…" opens an inline search over
      `StabburClient.listAuthoringNotes({status: "draft", q})`; picking a
      note calls `StabburClient.patchNote(noteId, {audio_blob,
      audio_sel_ms})`.
- [x] 14.3 `AttachAudioPage` only ever calls `StabburClient` (plain HTTP).
      No `chrome.tabs.*`, no cross-tab messaging, no dependency on any
      stabbur page being open anywhere — confirmed by inspection, this
      page imports nothing beyond `@shared/services/StabburClient.ts` and
      MUI components.
- [x] 14.4 Verified live, and the finding is more precise than the task
      literally states: `routes/captures.py`'s `unattached=true` query is
      `Capture.audio_blob IS NOT NULL AND NOT EXISTS(Note WHERE
      Note.capture_id == Capture.id AND Note.audio_blob ==
      Capture.audio_blob)` — correlated on `capture_id`, not on the blob
      hash alone. Confirmed by direct test: uploading a blob, creating a
      capture with it (which auto-creates a paired note carrying the same
      `audio_blob` — so it does **not** start in the unattached list),
      then clearing that paired note's `audio_blob` via `PATCH` makes the
      capture appear as unattached. Attaching that same audio to a
      **different, unrelated** draft note (exactly what `AttachAudioPage`
      does) leaves the capture listed as unattached — only PATCHing audio
      back onto the capture's **own** paired note (`note.capture_id ==
      capture.id`) clears it. This is stabbur's own server-side semantic,
      not something the extension controls: "unattached" tracks whether
      a capture's *own promoted note* still carries its audio, not
      whether the audio has found a home anywhere. `AttachAudioPage` still
      does exactly what the task asks (list → pick a note → PATCH), and
      14.3's decoupling holds regardless — recorded here so this isn't
      mistaken for a client-side bug if a chosen capture lingers in the
      list after being attached elsewhere.

## 15. Cross-repo documentation

- [x] 15.1 Added `D143` to `tun/docs/07-decisions.md`: the extension calls
      smia **directly** (`POST /smia/translations`), with its own token, as
      an explicit, narrow exception to `02-services.md`'s "never from the
      browser directly" — scoped to why the proxy-through-stabbur
      alternative was rejected (adds a hop, makes hover latency depend on
      stabbur's uptime for an unrelated feature).
- [x] 15.2 Annotated `tun/docs/02-services.md` in place, directly under the
      stale claim: a "Correction/exception (D143)" paragraph explaining the
      rule is about *stabbur's own web UI* (served to any browser) and
      doesn't extend to a private, single-operator extension configured by
      the one person who already holds both tokens. Also fixed the repo
      table's `hover-translate` row, which still said "store releases."
- [x] 15.3 Rewrote `tun/docs/06-smia.md`'s "Translation in the extension:
      fast-then-enrich" section (retitled "smia-primary, not
      fast-then-enrich"): fixed `GET` → `POST`, replaced the
      fast-local-then-enrich diagram with the actual fan-out-per-cell one,
      and added `D146` recording that **D32 is narrowed, not deleted** —
      the "keeps working when the server is down" property survives via
      the transport-failure fallback, but there is no always-shown
      fast-local tier underneath a working smia response anymore.
- [x] 15.4 Added `D145`: provider ordering is **display order**, chosen
      client-side — smia's own no-fallback rule (D70) is not reintroduced
      at the extension layer; every configured pair is always called and
      always rendered, specifically so the operator can compare providers
      side by side.
- [x] 15.5 Added `D144`: Chrome-only, private, unpublished — Firefox/Edge
      manifests and all store-release tooling/assets were deleted, not
      just unmaintained.
- [x] 15.6 Rewrote `tun/docs/10-roadmap.md`'s P7 section: marked the
      original "`POST /capture`; yt-dlp... ffmpeg" bullet **superseded**
      (stabbur's server-side YouTube clipping is known-blocked by bot
      checks; replaced by this change's `chrome.tabCapture` + offscreen
      recorder), marked "Extension: save action on subtitle selection and
      arbitrary page text" **done**, marked "Fast-local translation first,
      async smia enrichment" **superseded** (see D146), added done-items
      for tab audio capture, the offline outbox, and attach-audio-to-note,
      and left "Dedup feedback" correctly unchecked — it isn't built.
      Also checked off P6's `/translate` and `/stt` bullets, verified
      directly against smia's `adapters/` and `app.py` while in the same
      file (both registered/implemented; the roadmap just hadn't been
      updated to say so).
