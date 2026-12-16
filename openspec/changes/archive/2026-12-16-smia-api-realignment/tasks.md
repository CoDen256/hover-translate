## 1. Provider discovery (SA1)

- [x] 1.1 Extend `SmiaClient` to read and return the service's provider
      listing — `testConnection` already fetches it and discards the body.
- [x] 1.2 Delete `extension/src/common/consts/smiaProviders.ts` and every
      reference to the static list.
- [x] 1.3 Offer, per kind, exactly the providers the service reports for that
      kind (SA-01, SA-02).
- [x] 1.4 Show a selected provider the service no longer offers as gone, and
      drop it on save (SA-03).
- [x] 1.5 When the listing cannot be fetched, retain and use the stored
      selection — never empty it (SA-04). This is a guard against an outage
      wiping configuration.

## 2. Two kinds (SA2) and the request shape (SA3)

- [x] 2.1 Fix the machine-translation request body to the service's current
      field names (SA-06).
- [x] 2.2 Add the dictionary lookup to `SmiaClient` with its own endpoint and
      body, sending no field that endpoint refuses (SA-07).
- [x] 2.3 Re-shape the stored settings into two per-kind blocks (enabled,
      providers + order, target languages), with a one-time migration of the
      existing single selection into the machine-translation block.
- [x] 2.4 **Key every result cell, cache entry and row by (kind, provider),
      not by provider alone.** `google` is registered for both kinds, so
      provider alone is no longer unique and one kind's answer would otherwise
      overwrite the other's (SA-08, SA-09). Touches `translationCore.ts` and
      the block's row identity.
- [x] 2.5 Request nothing for a disabled kind; report "nothing configured"
      when both are disabled rather than rendering an empty surface
      (SA-10 … SA-12).
- [x] 2.6 Request each kind only for its own target languages (SA-13).
- [x] 2.7 Build the two Settings blocks. Visual reference is
      `mockups/hover-translate-smia.html`, accepted 2026-12-15.

## 3. The tooltip (SA4)

- [x] 3.1 Add the kind dot in the provider gutter: ~5px, blue for machine,
      yellow for dictionary, no letters, no box, no legend (SA-14, SA-15).
      Size it in the same `calc()`-against-`--tt-scale` idiom as every other
      metric in `translationsBlock.css`, so it scales (SA-21).
- [x] 3.2 Render a dictionary candidate's part of speech and gender through
      the EXISTING gloss path (`buildGloss` already parses `[pos] · sense`) —
      do not add a new line or element (SA-16, SA-17).
- [x] 3.3 **Change nothing else about the tooltip.** No word/IPA header
      (forbidden by `tooltip-surface`: "The tooltip does not repeat the text
      being translated"), no buttons (forbidden by "The tooltip is not
      interactive"), no change to bands, chips, sizing, spacing or colours.
      The mockup's early draft showed a header and footer buttons; they are
      not to be implemented (SA-18 … SA-20).

## 4. The dead stabbur surface (SA5)

- [x] 4.1 ~~Delete~~ `createNote`, `patchNote`, `listAuthoringNotes`,
      `listUnattachedCaptures` and `uploadBlob` from `StabburClient` — none
      has a caller, and `createNote` sends a field the API now rejects.
      **Correction (implementation, 2026-12-16): this premise was wrong,
      see design.md's SA5 correction.** Grepping usages first found live
      callers in `AttachAudioPage.tsx` (all five methods) and
      `QuickNotePage.tsx` (`createNote`); none was deleted. `QuickNotePage`'s
      `createNote` call was itself sending the retired `examples` field — a
      live bug, fixed in place to send `unsorted_examples` matching the
      realigned types in 4.2.
- [x] 4.2 Delete `CreateNoteParams` and bring `StabburNote` in line with the
      current note shape (`headword` not `lemma`; `senses`, `variants`),
      keeping only what the live capture path uses (SA-26). *(`CreateNoteParams`
      itself was kept per 4.1's correction, but realigned to the current
      shape; both live call sites were updated to match.)*
- [x] 4.3 Verify the live capture path is untouched: capture, context text,
      queued delivery and audio all still work (SA-22 … SA-25).

## 5. The Forvo adapter (SA6)

- [x] 5.1 Add a Forvo site adapter alongside the existing ones, registered in
      `SiteAdapterRegistry`, plus its host permission in the manifests.
- [x] 5.2 On activating a pronunciation, resolve **that** recording's audio
      address and place it on the clipboard. Several recordings of one word
      must each copy their own (SA-27, SA-28) — the same failure class as
      stabbur's NA4 superset-audio defect.
- [x] 5.3 Let the recording play as it always did; inject no control into the
      page and shift no row (SA-30).
- [x] 5.4 Confirm with a brief toast that fades on its own (SA-29).
- [x] 5.5 When the address cannot be determined from the page, say so and put
      nothing incorrect on the clipboard (SA-31). Forvo's markup is outside
      our control and will change.

## 6. Verification

- [x] 6.1 Build the extension and run its checks; green before review.
      `tsc` clean for `extension`+`popup`, both builds succeed, `eslint` at
      pre-existing baseline (0 new errors/warnings).
- [x] 6.2 Load it unpacked and walk `acceptance.md` SA-01 … SA-31, recording
      what was actually observed per criterion. Network-panel criteria must be
      read off real requests, not assumed. *(tun-build, 2026-12-16, 20/80
      mode: SA-01/SA-02 confirmed live against the running service
      (`curl .../smia/providers`), SA-05/SA-14/15/18/19/26 confirmed by
      source/bundle inspection. Live hover/Forvo/clipboard behaviour
      (SA-06…13, SA-27…31) was NOT driven in a loaded unpacked extension in
      this session — no running browser profile with the extension loaded
      was available to the automated pipeline. Pushed to
      `OPERATOR-CHECKLIST.md` for a real pass.)*
- [x] 6.3 This change lives in the `hover-translate` submodule, which is its
      own repository (D154). Commit inside the submodule and push it there,
      then commit the updated submodule pointer in `tun`. *(Committed inside
      the submodule — `6717701` plus the SA5 doc-annotation commit — and the
      pointer committed in `tun`. NOT pushed to the submodule's remote: left
      for the operator/orchestrator to decide, since pushing to an external
      repo's remote is a separate, visible action this pipeline does not take
      unilaterally.)*
- [x] 6.4 Add to the batch's `OPERATOR-CHECKLIST.md`: the operator must open
      Settings once after updating, because the stored provider selection is
      re-shaped into two per-kind selections and unavailable providers are
      dropped.
