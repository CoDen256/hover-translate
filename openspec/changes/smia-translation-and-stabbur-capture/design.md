## Context

What exists today, precisely:

- `TranslatorFactory.create(key)` returns **one** `BaseTranslator` (its
  documented `settings?` second parameter does not exist).
  `TranslationCore` holds that single instance and bakes
  `this.translator.key` into its cache key (`translationCore.ts:48`).
- `BaseTranslator.translate()` returns **one** result with flat optional
  strings: `{translatedText, dictionary?, transliteration?, transcription?}`.
  Those three extras are Google-API artifacts, not a general shape.
- `TooltipService` renders exactly one translation and already threads an
  `AbortSignal` through, handling `AbortError` in `TranslationCore`.
- Saved words are `savedTranslations` in `chrome.storage.local` — **not**
  `sync`, despite `CLAUDE.md`'s storage table.
- `MutationObserverService` already fires when a new `.ytp-caption-segment`
  appears, and `videoController` can read `currentTime`. Everything the
  YouTube provenance needs is already in hand.
- There is **no page-selection code at all**. No `window.getSelection()`
  anywhere; "selection" today means a set of subtitle word spans
  (`tooltipService.updateSelectedWords`).

What smia offers:

```
POST /smia/translations  {text, from, to, provider}
  → {provider, candidates: [{text, context?}]}
  providers: google, bing, deepl, dictcc_api, dictcc_static
  `from` is REQUIRED — there is no `auto` (smia app.py:73)
  no fallback, ever: the caller names one provider (D70/D-S1)
```

So the gap is not "more translators." It is that one-result-one-provider is
the wrong shape in three dimensions at once: candidates instead of a string,
N providers instead of one, and separate endpoints instead of bundled extras.

## Goals / Non-Goals

**Goals:**
- Delete more than is added; leave no unreachable code path behind.
- Translation comes from smia, with the operator choosing which providers
  answer and in what order.
- A capture is never lost to a network failure.
- Provenance (URL, title, YouTube timecode) survives into stabbur as
  structure.
- The extension and stabbur's editor never address each other.

**Non-Goals:**
- No prefetching, by explicit operator decision.
- No enrichment beyond translation. `/ipa`, `/inflections`, `/examples`,
  `/tts` are not called from here — those belong to stabbur's editor.
- No YouTube audio extraction. A timecode is provenance only.
- No Firefox, no Edge, no store publication.
- No rebase onto upstream.
- No proxying through stabbur for translation. Decided against (D1).

## Decisions

### D1 — The extension calls smia directly, not through stabbur

Alternatives considered: route translation through stabbur's existing
`POST /api/enrich/<kind>` pass-through proxy (which already covers
`translations`), giving one base URL and one token.

Chosen: call `/smia/translations` directly with smia's own token.

Rationale: the operator's call, and it holds up. stabbur's proxy exists so
that *stabbur's own web UI* — a page served to a browser — never handles
smia's credentials (`routes/enrich.py`'s docstring). That reasoning is about
a public web origin, and it does not transfer: a private, unpublished
extension configured by the one operator who owns both tokens is not an
untrusted browser context. Proxying would add a hop and make hover latency
depend on stabbur being up for a feature that has nothing to do with notes.

Consequence to accept openly: **`tun/docs/02-services.md`'s claim that smia
is "never [called] from the browser directly — smia's token and address stay
server-side-only" now has an exception**, and `06-smia.md`'s fast-then-enrich
sketch (which says `GET smia /translations`, wrong verb and wrong implied
caller) needs correcting. Both are doc tasks, not code tasks.

### D2 — Ordered providers × ordered languages, rendered as a matrix

The operator selects an ordered `providers[]` and an ordered
`targetLanguages[]`. The tooltip renders the full cross product, providers as
rows in the chosen order, languages as columns in the chosen order:

```
            en              de
  dictcc    hund /dog       Hund
  google    dog             Hund
```

Alternatives considered: walk down the provider order and stop at the first
non-empty result (one answer); show one row on hover and the matrix on click.

Chosen: render everything, always.

Rationale: the operator states the working configuration is **2 providers × 2
languages** — four cells. At that size a matrix is simply more informative
than a winner: providers genuinely disagree, and seeing dict.cc's sense split
next to Google's single gloss is the point of choosing providers at all. A
first-hit walk-down would throw away exactly the information the
multi-provider setting exists to surface.

The ordering is not a priority chain, then — it is **display order**. Worth
naming, because "provider priority" invites the walk-down reading, and
nothing in this design consults the order to decide *whether* to call
something. Everything selected is always called.

Scaling note: the cross product is the cost model. 5 providers × 3 languages
is 15 requests per hovered word with no prefetch, which would be
unreasonable. This design does not forbid it; it is sized for the stated 2×2
and the settings UI should make the multiplication visible rather than
silently inviting it.

### D3 — Progressive rendering, and abort on pointer-leave

Each cell issues its own request and paints when it resolves, showing a
skeleton until then. The tooltip never awaits the set.

Rationale: `Promise.all` makes every hover cost the *slowest* selected
provider. With no prefetch (D4) that latency is on the critical path of every
single hover, so the difference is not cosmetic.

Abort is mandatory rather than nice: fanning out per hover means a pointer
sweeping across a subtitle line can queue dozens of in-flight requests within
a second. `TranslationCore` already propagates an `AbortSignal` and already
swallows `AbortError`, so the mechanism exists — it just now applies to a set
of requests instead of one.

### D4 — No prefetching

Translation fires on hover only. `MutationObserverService`'s cue-change
signal is **not** used to warm the cache.

Rationale: explicit operator decision, restated under challenge. Recorded
here with its consequence so it is not quietly revisited: the first hover on
any uncached word costs a full round trip to the VPS, and removing the local
Google tier (D5) means there is no instant answer underneath it. The existing
`autoPause` setting — which pauses the video on hover — is what makes this
livable in practice, and it should stay on by default.

Two caches still absorb repeats: smia's own server-side cache on
`(kind, provider, sha256(input))`, and this extension's `storage.local` LRU,
which is kept and re-keyed per (provider, language).

### D5 — Google survives as a transport-failure fallback only

The local `GoogleTranslator` is kept. It is invoked **only** when the smia
request fails at the transport level (unreachable, timeout, 5xx) — never when
smia answers successfully with zero candidates.

Rationale: the operator asked for a fallback, and this is the honest scope
for one. An empty result from `dictcc_static` is a *fact about dict.cc*;
replacing it with a Google gloss would present a different provider's answer
in a cell labelled with dict.cc's name. That is precisely the information-hiding
D70 removed from smia when it killed fallback chains ("smia picking for them
would hide information from a caller that wants it").

**Shape normalization**: Google returns one flat result carrying
`dictionary`/`transliteration`/`transcription`. Those are dropped, and the
translation is normalized into a single candidate, so the tooltip has one
shape in every mode. Passing them through would mean the tooltip grows extra
sections *only when the server is down*, which reads as a bug.

Cells rendered from the fallback are labelled as such. A silent substitution
would make a provider comparison meaningless.

`bing`'s local copy is deleted rather than kept alongside: it offers no
capability Google's does not in a fallback role, and it remains available as
a smia provider.

### D6 — One base URL, two prefixes, two tokens, all in `storage.local`

Settings hold one host plus two tokens. Paths are derived:
`<host>/smia/*` and `<host>/stabbur/*` — which is how Caddy already routes
them (`caddy/Caddyfile:184` and `:155`).

Tokens go in `chrome.storage.local`, never `sync`. `sync` ships its contents
to Google's servers, which is the wrong place for a bearer token even for a
private extension.

`__API_URL__` and the `process.env.API_URL` build-time define are removed
with phase 1. Configuration is runtime, typed by the operator, so the same
build works against local dev and the VPS.

### D7 — The language-code seam is mapped at exactly one point

smia speaks `nb` (its `dictcc_static` `_PAIRS` are keyed `nb`; `/examples`
rejects anything else). stabbur's `notes.source_lang` is `no`.

One mapping module owns this. Captured `translations` are sent to stabbur
**with smia's own codes intact**, because stabbur stores them verbatim as a
record of what the provider answered; only `source_lang` uses stabbur's
vocabulary. The two are deliberately not reconciled.

Rationale: string literals for language codes scattered across a client that
talks to two services with different vocabularies is how a silent
wrong-language bug gets shipped.

### D8 — Two distinct creation gestures, never one with a flag

```
  MANUAL                          CAPTURE
  popup, nothing selected         selection on a page
  POST /stabbur/api/notes         POST /stabbur/api/captures
  origin=manual                   origin=capture (+capture_id, server-side)
  no stabbur change needed        needs captures-provenance-and-promote
```

They stay separate surfaces in the UI, and "manual" is never the convenient
default for something that was actually captured.

Rationale: this is a one-way door in stabbur. `origin` is immutable
(`routes/notes.py:193`) and `ck_notes_manual_origin_has_no_provenance`
forbids attaching a `capture_id` to a manual note afterwards. A note posted
as `manual` while standing on a page can **never** be corrected into a
capture. Collapsing the two gestures into one form with an optional
"include page info" checkbox would make that permanent mislabelling one
mis-click away.

The manual path needs `type` (default `word`) and `source_lang` (default
`no`) because `POST /api/notes` requires them.

### D9 — The outbox is two stores, and the flush is idempotent

```
text capture   → chrome.storage.local  (alongside savedTranslations)
audio capture  → IndexedDB             (the bytes)
flush          → POST /stabbur/blobs → sha256
                 POST /stabbur/api/captures {id, audio_blob, source, ...}
```

Every outbox entry carries a **client-generated UUID** used as the capture's
id, generated at capture time and reused on every retry.

Rationale: `chrome.storage.local` is not a place to put megabytes of
recording, so audio forces IndexedDB; text does not, and reusing the existing
store avoids a second mechanism for no gain.

The idempotency key is the part that matters. The failure mode that bites is
not "the request failed" — it is "the request succeeded and the response was
lost," after which a correct client retries. Without a stable id, each retry
mints a duplicate note, and duplicates survive into Mjølnir's deck where they
are worse than a dropped capture. stabbur's side of this is specified in
`captures-provenance-and-promote` D4.

A half-failed flush can leave an uploaded blob with no capture row. Harmless:
blobs are content-addressed and an unreferenced one costs ~30 KB.

### D10 — Audio attaches through the blob store, not through a channel

The recorder uploads, creates a capture, and stops. Attaching a recording to
an existing note is either: the popup lists unattached captures
(`GET /stabbur/api/captures?unattached=true`) and `PATCH`es the chosen note's
`audio_blob`; or stabbur's editor offers the same unattached list from its own
database.

Alternatives considered and rejected:

- **The extension reads the editor's open tab.** Technically feasible —
  stabbur's UI does keep `#/notes/<id>` in the hash (`ui/ui.js:387`) — but it
  guesses intent, and two stabbur tabs open means silently patching the wrong
  note.
- **The editor calls the extension** via `externally_connectable`. This makes
  stabbur's UI hardcode an extension id, inverting the dependency so that a
  service depends on a browser extension.

Rationale: both rejected options make the two systems know about each other.
This ecosystem refuses that everywhere — stabbur must not know hub exists
(D44), and `import_ref` is deliberately "a reference, not a dependency."
Routing the handoff through the blob store achieves the same outcome using
only endpoints that already exist (`POST /blobs`, `PATCH /api/notes/<id>`
already accepts `audio_blob`), and it survives a closed tab, a browser
restart, or a week's delay.

### D11 — Rolling buffer, wide clip, selection as a range

The recorder keeps a rolling buffer of recent tab audio, so "keep that" works
*after* the sentence is heard. What is uploaded is the **wide, padded clip**;
the interesting span is recorded separately as `audio_sel_ms [start, end]`.

Rationale: record-on-press means always missing the thing you wanted — the
decision to keep audio is made *after* hearing it. And per
`tun/docs/03-data-model.md`, `audio_blob` is the padded clip with
`audio_sel_ms` naming the selection inside it; keeping the wide clip means a
bad trim stays fixable in stabbur months later, where uploading only trimmed
bytes makes it permanent.

Tab audio capture requires `chrome.tabCapture` plus an **offscreen document**
— a service worker cannot reliably hold a `MediaRecorder`, since it gets
killed mid-recording. Neither API exists in Firefox, which is part of why
phase 1 drops it.

### D12 — Dispose before re-init

`content.ts` gains teardown: the observer disconnects, listeners detach, and
in-flight requests abort before `main()` constructs replacements.

Rationale: `content.ts:49` currently re-runs `main()` from
`storage.onChanged` with no teardown, so every settings edit leaks another
`MutationObserverService` and another set of listeners. Pre-existing, but this
change adds a selection listener, an audio graph, and a fan-out of abortable
requests to the same lifecycle — a leak that is survivable today becomes a
real malfunction. Fixed in phase 1, before anything is added on top.

## Risks / Open Questions

- **No prefetch plus fan-out is the latency story, and it is untested.** 2×2
  with an uncached word is four round trips to a VPS before the tooltip is
  complete. If this reads as sluggish in practice, the fix is prefetch on cue
  change (D4) — which was explicitly declined, so this is logged as the
  expected first complaint, not as a hidden assumption.
- **Tab audio capture is unverified.** Whether `tabCapture` mutes the tab
  unless audio is re-piped to the speakers, and whether DRM-protected players
  can be captured at all, are both unknown here. Cineby's DRM status is still
  open as Q05 in `tun/docs/09-open-questions.md`. This should be spiked before
  phase 3's recorder is built, not discovered during it — a half-checked
  constraint should not shape the design.
- **The matrix UI has no mockup.** stabbur's recent changes
  (`lemma-first-suggestions`, `smia-enrichment-panel`,
  `origin-scoped-triage-belt`) each treated an in-tree HTML mock as the
  source of truth for layout. The tooltip matrix probably deserves the same
  before it is built.
- **Deleting now makes a future rebase harder.** Every upstream commit
  touching the deleted OAuth/htApi/popup-auth/packaging files becomes a
  conflict to re-adjudicate. Accepted deliberately — the fork is ~8.5 months
  behind with no `upstream` remote configured, and the deleted surfaces are
  exactly the ones not wanted back.
- **Open**: whether the auto-promoted capture's note `type` should be
  inferred from the selection (multi-word → `expression`) or always default
  to `word` with an override. Mirrors the same open question on stabbur's side.
- **Open**: whether `savedTranslations` keeps its current meaning (a browsable
  local dictionary) in addition to being the outbox, or becomes outbox-only
  once stabbur is the real destination. The Dictionary page and
  `ExportTranslations` are kept either way; what differs is whether a
  successfully-flushed entry leaves the list.
