# Design: smia-api-realignment

Decided with the operator, 2026-12-15, against `mockups/hover-translate-smia.html`.
Item ids (SA1…SA6) are used by `acceptance.md` and `tasks.md`.

hover-translate is an external client (D154). Nothing in this change touches
smia, stabbur or any deployed service; it consumes those APIs as they already
are. It is built and installed from this repository as a browser extension, not
by the stack's compose.

## What was actually verified, 2026-12-15

Read from the running code on both sides, not inferred:

| | hover-translate sends / offers | smia expects / registers |
|---|---|---|
| `/translations` body | `{ text, from, to, provider }` | `{ query, lang_from, lang_to }` + `provider` |
| `/translations` providers | `dictcc_static`, `dictcc_api`, `deepl`, `google`, `bing` | `google`, `bing` |
| `/definitions` providers | *(no concept)* | `ordbokene`, `dictcc_api`, `dictcc_static`, `lexin`, `kaikki`, `google` |
| `/links` providers | *(no concept)* | `forvo`, `filmot` |

So the tooltip 400s on field names first, and would 400 on three of five
providers even after that. `deepl` is registered for no kind at all.

Also verified: hover-translate's **live** stabbur path is fine.
`createCapture`, `POST /blobs` and the YouTube-cookie sync are the only
stabbur calls with callers, and `POST /api/captures` still accepts exactly
what is sent — the server now folds `context_text` into the note's unsorted
examples itself. The broken stabbur surface is all dead code (SA5).

## SA1 — providers come from the service

`smiaProviders.ts` is a hand-maintained static list, and its own header comment
says it is "not fetched live". That is the root cause of the stale-provider
half of the breakage, and it will recur.

**The mechanism already exists.** `SmiaClient.testConnection` already calls
`GET /providers` — and throws the body away, using only the status. The service
answers `{ translations: [...], definitions: [...], links: [...], ..., counts }`.
stabbur's authoring UI consumes the same endpoint through its own
`/api/enrich/providers` proxy, which is the precedent the operator pointed at.

Three behaviours were specified because each is a way to get this wrong:

- A provider the service **no longer offers** is shown as gone and dropped on
  save — not silently requested forever, which is `deepl` today.
- A provider registered for **both kinds** (`google` is) is requested once per
  kind and kept distinct. See SA2's keying note; this is the subtle one.
- If the service is **unreachable**, the stored selection is retained, not
  emptied. Discovery must not be able to wipe configuration during an outage.

## SA2 — two kinds, configured independently

The service's own words, in `app.py`, when `/translations` is handed a `pos`:

> `unknown field: pos — /translations returns one unlabelled rendering; call
> /definitions for a dictionary lookup`

The operator's decision: **two settings blocks**, each with its own enable
toggle, provider list and order, and target languages. Either can be turned
off. With the dictionary off, behaviour is exactly today's.

### The keying consequence

`translationCore` caches and addresses a result cell by `(text, from, to,
provider)` and the tooltip names a provider once per band. **`google` is
registered for both kinds.** With two kinds live, provider alone stops being
unique and one kind's answer would overwrite the other's in the cache and in
the grid. Every cell key, cache key and row identity must become
**(kind, provider)**.

This is the one part of the change that is not a local edit, and it is the
most likely place for a silent bug. Acceptance SA-08 and SA-09 exist for it.

## SA3 — the request shape

Mechanical: `{text, from, to}` becomes `{query, lang_from, lang_to}` for the
machine-translation kind, and the dictionary kind uses its own body. Worth
stating only because it is the reason nothing works today.

## SA4 — the tooltip

**The tooltip is not being redesigned.** The operator's instruction was
explicit: the existing design is good, the mockup is inspiration for two
details only, and the builder must not implement it one-to-one.

An earlier draft of the mockup showed a word-and-IPA header and `Capture` /
`Forvo` buttons in the tooltip footer. **Both were wrong and are removed.**
The header contradicts a recorded requirement — `tooltip-surface`: *"The
tooltip does not repeat the text being translated"*, from D4 of
`capture-and-tooltip-ux` — and the footer buttons contradict *"The tooltip is
not interactive"*. The `.tt-foot` element exists only to carry the
service-unreachable strip. The accepted mockup now reproduces the real
band-and-chip block with its own CSS copied from `translationsBlock.css`.

Take exactly two things:

1. **A kind dot** in the provider gutter — about 5px, blue for a machine
   rendering, yellow for a dictionary entry. No letters, no box, no legend.
   The operator rejected two earlier sizes of a lettered `mt`/`dict` chip
   before settling on the dot.
2. **Part of speech and gender in the existing gloss line** for dictionary
   rows. `buildGloss` already parses and renders a `[pos] · sense` shape, so
   this fills a line the block has rather than adding one.

Nothing else about sizing, bands, chips, colours or spacing changes.

## SA5 — the dead stabbur surface

`createNote`, `patchNote`, `listAuthoringNotes`, `listUnattachedCaptures` and
`uploadBlob` have no callers. `createNote` sends `examples: string[]`, which
the authoring API now rejects outright (`RETIRED_FIELDS`), and `StabburNote`
still declares `lemma` with no `senses`, `headword` or `variants`.

**Correction (implementation, 2026-12-16): this premise was wrong.** Grepping
usages before deleting found live callers in `AttachAudioPage.tsx` (all five
methods, for the attach-audio flow) and `QuickNotePage.tsx` (`createNote`).
None of the five methods was deleted. `QuickNotePage`'s `createNote` call was
itself sending the retired `examples` field — a live bug, now fixed to send
`unsorted_examples: [{ nb: trimmedContext }]` matching the realigned
`CreateNoteParams`/`StabburNote` shape below. Both call sites were updated
for the new field names (`headword`, `senses`, `variants`,
`unsorted_examples`) so they stay consistent with the realigned types.

Deleting them is the point: they are a loaded gun for whoever calls one next,
and keeping them means keeping a type that describes a note shape that no
longer exists. The types that the live capture path *does* use stay and are
brought in line with the current shape.

Deliberately not in scope: making captures "richer" by sending structured
sense examples. The server already does the right thing with `context_text`,
and the operator did not ask for it.

## SA6 — the Forvo audio address

The service's `/links` provider gives the Forvo **page** URL
(`forvo.com/word/hygge/#no`) — a pure function of (query, lang), with no
network call. That is not what the operator needs: they need the **audio
file** address, which today means opening the network tab.

That address exists in the page the extension is already running in, so this
is a site adapter, alongside `YouTubeSiteAdapter`, `NetflixSiteAdapter`,
`NrkTvSiteAdapter`, `JellyfinSiteAdapter` and `CinebySiteAdapter`.

Interaction, chosen by the operator over an injected per-row copy button:
**clicking a pronunciation plays it as always and additionally copies its
address**, confirmed by a brief toast that fades on its own. Nothing is
injected into Forvo's layout and no row shifts.

Specified because it is the obvious failure: with several recordings of one
word, the address copied must be **the one clicked**. This is the same class
of bug as stabbur's superset-audio defect (NA4), where two recordings of one
phrase both resolved to the first.

The spec says "cannot be determined" must be reported rather than copying
something wrong — a third-party page's markup is outside our control and will
change.
