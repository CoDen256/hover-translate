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
- [ ] 4.3 Code-reviewed (every observer/listener/interval/timeout added in 4.1
      has a matching removal in dispose(), and 4.2 calls dispose before every
      reconstruction) and the full build passes clean. Live verification —
      loading `staging/chrome` unpacked, editing settings ~10× on a YouTube
      tab, and counting observers/listeners in devtools — handed to the
      operator to run themselves; not done by this session.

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

- [ ] 6.1 A `SmiaClient` with one method: `translate({text, from, to,
      provider, signal})` → `{provider, candidates}`. It owns the bearer
      header and nothing else.
- [ ] 6.2 Settings: backend host, smia token, stabbur token — all written to
      `chrome.storage.local` (D6), never `sync`. Add a "test connection"
      control; a wrong token is otherwise indistinguishable from a wrong host.
- [ ] 6.3 One language-code mapping module (D7). smia `nb` ↔ stabbur `no`.
      No language-code literals anywhere else.
- [ ] 6.4 Unconfigured state: translation and capture both report "not
      configured" rather than failing opaquely.

### 7. Multi-provider translation core

- [ ] 7.1 Replace `TranslatorFactory` + the single injected translator with a
      `providers[]`-driven `TranslationCore` returning a result **per
      (provider, language)** rather than one result.
- [ ] 7.2 Re-key the `storage.local` LRU per (text, from, to, provider).
      Keep the 5000-entry bound and the existing load/save behaviour.
- [ ] 7.3 Implement D5's fallback: on transport failure only (unreachable,
      timeout, 5xx), call the local `GoogleTranslator`, normalize to a single
      candidate, **drop** `dictionary`/`transliteration`/`transcription`, and
      tag the result as fallback-sourced.
- [ ] 7.4 Confirm a successful response with zero candidates does **not**
      trigger the fallback. Test this explicitly — it is the decision most
      likely to be "helpfully" broken later.
- [ ] 7.5 Delete `BaseTranslator`'s flat `dictionary`/`transliteration`/
      `transcription` fields from the shared result type, or keep them only
      on the local Google adapter's own internal shape.
- [ ] 7.6 Settings migration **5** via the existing
      `SettingsMigrationsService`: `translator: "google"|"bing"` →
      `providers: string[]`, `targetLanguages: string[]`; `sourceLanguageCode`
      `"auto"` → a concrete code. Bump `SETTINGS_VERSION` to 5.

### 8. The tooltip matrix

- [x] 8.1 Built `assets/tooltip-matrix-mockup.html`: provider rows ×
      language columns, with per-cell states (resolved candidates with
      sense/context labels, in-flight skeleton, per-cell error, a clean
      "no match" empty result kept visually distinct from a
      fallback-sourced cell), plus a settings-panel section showing ordered
      provider/language lists and the visible N×M request-cost note (8.6).
      Published for review and approved by the operator as-is before any
      real implementation.
- [ ] 8.2 Render providers as rows in the configured order, languages as
      columns in the configured order. Sized for 2×2.
- [ ] 8.3 Progressive fill (D3): each cell paints on its own resolution, with
      a skeleton until then. **No `Promise.all`.**
- [ ] 8.4 Per-cell error state, so one failing provider does not blank the
      tooltip.
- [ ] 8.5 Abort every in-flight request for a target on pointer-leave.
      Verify by sweeping the pointer across a full subtitle line and
      confirming no orphan requests continue (check the network panel, do not
      assume).
- [ ] 8.6 Make the cross product visible in settings — show the operator that
      *N providers × M languages = N×M requests per hover*. The design is
      sized for 4; nothing prevents 15.
- [ ] 8.7 Keep `autoPause` on by default (D4) — it is what makes a
      non-prefetched network hover usable.

### 9. Confirm no prefetch

- [ ] 9.1 Verify `MutationObserverService`'s cue-change path issues **zero**
      translation requests. Watch the network panel through a full subtitle
      sequence with no hovering.
- [ ] 9.2 Measure and record the real first-hover latency against the VPS for
      2×2. If it is bad, the answer is still not prefetch — it was declined;
      log the number so the trade-off is evidenced rather than argued.

## Phase 3 — Capture to stabbur (needs `captures-provenance-and-promote`)

### 10. Stabbur client and the manual note path

- [ ] 10.1 A `StabburClient`: `createNote`, `createCapture`, `uploadBlob`,
      `patchNote`, `listUnattachedCaptures`.
- [ ] 10.2 Popup quick-note surface (D8): text field, optional translate,
      save. `POST /api/notes` with `origin="manual"`, `type` defaulting to
      `word`, `source_lang` defaulting to `no`.
- [ ] 10.3 Carry any obtained translations into the note as
      `[{lang, text}]`.
- [ ] 10.4 Keep this surface strictly separate from capture. No "include
      page info" option on it — `origin` is immutable in stabbur and a manual
      note can never be corrected into a capture (D8).
- [ ] 10.5 Verify against stabbur **as it stands today** — this task needs no
      stabbur change and should be proven before phase 3's dependency lands.

### 11. Text capture

- [ ] 11.1 A page-selection path. There is none today — no
      `window.getSelection()` anywhere in this repo. Add `contextMenus` or a
      keyboard shortcut (choose one and record why).
- [ ] 11.2 Build `source = {web: url, title}`, plus surrounding context for
      `context_text`. Decide and record how much context is "surrounding".
- [ ] 11.3 On a site adapter's page, extend `source` to
      `{youtube: videoId, cueStartMs, cueEndMs, url, title}` using
      `YouTubeSiteAdapter` + `videoController.currentTime`.
- [ ] 11.4 Confirm a YouTube capture sends **no audio and requests none**
      (spec: a timecode asserts provenance only).
- [ ] 11.5 Generate the capture's UUID at capture time and persist it with
      the outbox entry (D9) — not at send time.

### 12. Outbox

- [ ] 12.1 Text outbox in `chrome.storage.local`, alongside
      `savedTranslations`.
- [ ] 12.2 Audio outbox in **IndexedDB** — `chrome.storage` cannot hold
      recordings (D9).
- [ ] 12.3 Flush ordering: `POST /blobs` → sha256 → `POST /api/captures`.
      Retry the whole entry with its original id on failure.
- [ ] 12.4 Verify the retry-after-lost-response case produces exactly one
      note (the reason the id exists).
- [ ] 12.5 Surface pending/failed count in the popup. A silent outbox is
      indistinguishable from a working one.
- [ ] 12.6 Decide and record whether a flushed entry leaves
      `savedTranslations` or stays as a browsable local dictionary (design
      Open Questions).

### 13. Tab audio capture

- [ ] 13.1 **Spike first** (design Risks): does `chrome.tabCapture` mute the
      tab unless audio is re-piped to `destination`? Can a DRM-protected
      player be captured at all? Cineby's DRM status is still open as Q05 in
      `tun/docs/09-open-questions.md`. Write the findings down before
      building — do not let a half-checked constraint shape the recorder.
- [ ] 13.2 Add `offscreen` and `tabCapture` to `manifest.chrome.json`.
- [ ] 13.3 Offscreen-document recorder — a service worker cannot reliably
      hold a `MediaRecorder` (it is killed mid-recording).
- [ ] 13.4 Rolling buffer (D11), so audio from *before* the keypress is
      included. Record and justify the window length.
- [ ] 13.5 Upload the **wide** clip; record the interesting span as
      `audio_sel_ms [start, end]`. Never trim the stored bytes.
- [ ] 13.6 Verify the tab's own audio still reaches the speakers while
      recording.

### 14. Attaching audio to an existing note

- [ ] 14.1 Popup list of unattached captures from
      `GET /api/captures?unattached=true`, newest first.
- [ ] 14.2 Pick a note (`GET /api/notes/authoring?status=draft&q=…`) and
      attach via `PATCH /api/notes/<id> {audio_blob, audio_sel_ms}`.
- [ ] 14.3 Confirm the attachment works with **no stabbur editor tab open**,
      and that no message passing or tab inspection is involved anywhere
      (D10 — this is the requirement that keeps the two systems decoupled).
- [ ] 14.4 Confirm an attached capture disappears from the unattached list.

## 15. Cross-repo documentation

- [ ] 15.1 ADR row in `tun/docs/07-decisions.md`: the extension calls smia
      **directly**, with its own token, as an explicit exception to
      `02-services.md`'s "never from the browser directly" (D1).
- [ ] 15.2 Annotate `tun/docs/02-services.md` in place with that exception —
      tun's convention is that a stale claim must not be readable without
      its correction.
- [ ] 15.3 Correct `tun/docs/06-smia.md`'s "Translation in the extension:
      fast-then-enrich" block: the verb is `POST` not `GET`, and the local
      fast tier is now a transport-failure fallback rather than the primary
      path. D32 is narrowed, not deleted — record that.
- [ ] 15.4 ADR row: provider ordering is **display order**, decided
      client-side; smia's no-fallback rule (D70) is not being reintroduced.
- [ ] 15.5 ADR row: Chrome-only, private, unpublished. Firefox/Edge and the
      store listings are dropped.
- [ ] 15.6 Update `tun/docs/10-roadmap.md` — P7 (capture) is in progress
      across this change and stabbur's `captures-provenance-and-promote`.
