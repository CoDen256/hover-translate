## Why

hover-translate's calls into the linguistics service are broken against the
service as it exists today. Verified against the running code on 2026-12-15:

1. **Every tooltip lookup fails with a 400.** `SmiaClient.translate` sends
   `{ text, from, to, provider }`. The service's `/translations` requires
   `{ query, lang_from, lang_to }` and answers a missing-field 400. There is no
   compatibility shim on either side.
2. **Three of the five offered providers no longer exist for that kind.**
   `smiaProviders.ts` is a hand-maintained static list offering
   `dictcc_static`, `dictcc_api`, `deepl`, `google`, `bing`. The service
   registers only `google` and `bing` for `/translations`; the two dict.cc
   entries moved to `/definitions`, and `deepl` is registered for no kind at
   all. Each of the three answers 400.
3. **The service split one lookup into two kinds, and the extension has no
   concept of it.** `/translations` is machine translation only — one
   unlabelled rendering per provider, and a `pos` field is explicitly refused
   with *"call /definitions for a dictionary lookup"*. `/definitions` is the
   dictionary lookup, returning `(entry, pos, gender)` groups with sense items
   (D171), from `ordbokene`, `dictcc_api`, `dictcc_static`, `lexin`, `kaikki`
   and `google`. The extension threads a single `provider` through one results
   grid. This is why dict.cc appears to have stopped working: it did not
   disappear, it changed kind.

The static provider list is the root cause of (2) and will cause (2) again.
The operator's direction was to stop maintaining it by hand and ask the
service, as the authoring UI already does.

Separately, obtaining a Forvo recording's audio URL currently means opening the
browser's network tab by hand.

This change is batch `stabbur-ui-review`, package `adjustment to new api v2`.
It was designed with the operator on 2026-12-15 against
`mockups/hover-translate-smia.html`.

## What Changes

- **Providers are discovered from the service, not hard-coded.** The extension
  reads the service's provider listing — which it already fetches, and
  discards, to test connectivity — and offers exactly what is registered.
  A provider the service no longer offers is shown as gone and dropped on
  save, instead of silently failing every lookup.
- **Translation and dictionary become two independently configured lookups**,
  each with its own provider selection and order and its own target languages.
  Either may be turned off entirely; turning dictionary off restores exactly
  today's behaviour.
- **Requests use the service's current field names.**
- **The tooltip marks which kind a row came from** with a small coloured dot
  before the provider name. Dictionary rows additionally carry part of speech
  and gender in the gloss line the block already renders.
- **The dead, now-broken client methods are removed.** `createNote`,
  `patchNote`, `listAuthoringNotes`, `listUnattachedCaptures` and `uploadBlob`
  have no callers; `createNote` would 400 on `examples`, a field the authoring
  API retired. The note type is brought in line with the current note shape
  (`headword`, `senses`, `variants`).
  **Correction (implementation, 2026-12-16):** these are not dead — grepping
  usages found live callers in `AttachAudioPage.tsx` and `QuickNotePage.tsx`.
  All five methods were kept; only the type realignment happened, plus a
  fix to `QuickNotePage`'s create-note call, which was sending the retired
  `examples` field and would have 400ed. See SA5 in design.md.
- **Clicking a pronunciation on Forvo puts its audio URL on the clipboard**,
  via a site adapter alongside the existing YouTube, Netflix, NRK, Jellyfin and
  Cineby ones.

**BREAKING** (operator-facing, not an API): the stored provider selection is
re-shaped into two per-kind selections, and providers the service no longer
offers are dropped. The operator reviews the result once in Settings.

## Capabilities

### New Capabilities

- `forvo-audio-link`: obtaining a Forvo recording's audio URL by clicking it,
  without inspecting network traffic by hand.

### Modified Capabilities

- `smia-translation`: the service offers two distinct lookup kinds, configured
  independently; the available providers are discovered from the service
  rather than hard-coded; requests use the service's current field names.
- `tooltip-surface`: a result row states which kind produced it, and a
  dictionary result carries its part of speech and gender.

## Impact

- `extension/src/common/translators/SmiaClient.ts` — request shape, the second
  kind, provider discovery.
- `extension/src/common/consts/smiaProviders.ts` — the static list is removed.
- `extension/src/common/types/settings.ts`, `backendConfigService.ts` — two
  per-kind selections, and a one-time migration of the existing one.
- `extension/src/content/core/translationCore.ts` — a result cell is keyed by
  (kind, provider), **not by provider alone**: `google` is registered for both
  kinds, so provider alone is no longer unique.
- `extension/src/common/ui/translationsBlock/` — the kind dot and the gloss.
- `extension/src/common/services/StabburClient.ts`,
  `extension/src/common/types/stabbur.ts` — dead-method removal, type
  realignment.
- A new Forvo site adapter and its host permission.
- **No change to any service in the ecosystem.** This change is entirely
  inside the external client (D154); it consumes the smia and stabbur APIs as
  they already are.
