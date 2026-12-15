## 1. Provider discovery (SA1)

- [ ] 1.1 Extend `SmiaClient` to read and return the service's provider
      listing — `testConnection` already fetches it and discards the body.
- [ ] 1.2 Delete `extension/src/common/consts/smiaProviders.ts` and every
      reference to the static list.
- [ ] 1.3 Offer, per kind, exactly the providers the service reports for that
      kind (SA-01, SA-02).
- [ ] 1.4 Show a selected provider the service no longer offers as gone, and
      drop it on save (SA-03).
- [ ] 1.5 When the listing cannot be fetched, retain and use the stored
      selection — never empty it (SA-04). This is a guard against an outage
      wiping configuration.

## 2. Two kinds (SA2) and the request shape (SA3)

- [ ] 2.1 Fix the machine-translation request body to the service's current
      field names (SA-06).
- [ ] 2.2 Add the dictionary lookup to `SmiaClient` with its own endpoint and
      body, sending no field that endpoint refuses (SA-07).
- [ ] 2.3 Re-shape the stored settings into two per-kind blocks (enabled,
      providers + order, target languages), with a one-time migration of the
      existing single selection into the machine-translation block.
- [ ] 2.4 **Key every result cell, cache entry and row by (kind, provider),
      not by provider alone.** `google` is registered for both kinds, so
      provider alone is no longer unique and one kind's answer would otherwise
      overwrite the other's (SA-08, SA-09). Touches `translationCore.ts` and
      the block's row identity.
- [ ] 2.5 Request nothing for a disabled kind; report "nothing configured"
      when both are disabled rather than rendering an empty surface
      (SA-10 … SA-12).
- [ ] 2.6 Request each kind only for its own target languages (SA-13).
- [ ] 2.7 Build the two Settings blocks. Visual reference is
      `mockups/hover-translate-smia.html`, accepted 2026-12-15.

## 3. The tooltip (SA4)

- [ ] 3.1 Add the kind dot in the provider gutter: ~5px, blue for machine,
      yellow for dictionary, no letters, no box, no legend (SA-14, SA-15).
      Size it in the same `calc()`-against-`--tt-scale` idiom as every other
      metric in `translationsBlock.css`, so it scales (SA-21).
- [ ] 3.2 Render a dictionary candidate's part of speech and gender through
      the EXISTING gloss path (`buildGloss` already parses `[pos] · sense`) —
      do not add a new line or element (SA-16, SA-17).
- [ ] 3.3 **Change nothing else about the tooltip.** No word/IPA header
      (forbidden by `tooltip-surface`: "The tooltip does not repeat the text
      being translated"), no buttons (forbidden by "The tooltip is not
      interactive"), no change to bands, chips, sizing, spacing or colours.
      The mockup's early draft showed a header and footer buttons; they are
      not to be implemented (SA-18 … SA-20).

## 4. The dead stabbur surface (SA5)

- [ ] 4.1 Delete `createNote`, `patchNote`, `listAuthoringNotes`,
      `listUnattachedCaptures` and `uploadBlob` from `StabburClient` — none
      has a caller, and `createNote` sends a field the API now rejects.
- [ ] 4.2 Delete `CreateNoteParams` and bring `StabburNote` in line with the
      current note shape (`headword` not `lemma`; `senses`, `variants`),
      keeping only what the live capture path uses (SA-26).
- [ ] 4.3 Verify the live capture path is untouched: capture, context text,
      queued delivery and audio all still work (SA-22 … SA-25).

## 5. The Forvo adapter (SA6)

- [ ] 5.1 Add a Forvo site adapter alongside the existing ones, registered in
      `SiteAdapterRegistry`, plus its host permission in the manifests.
- [ ] 5.2 On activating a pronunciation, resolve **that** recording's audio
      address and place it on the clipboard. Several recordings of one word
      must each copy their own (SA-27, SA-28) — the same failure class as
      stabbur's NA4 superset-audio defect.
- [ ] 5.3 Let the recording play as it always did; inject no control into the
      page and shift no row (SA-30).
- [ ] 5.4 Confirm with a brief toast that fades on its own (SA-29).
- [ ] 5.5 When the address cannot be determined from the page, say so and put
      nothing incorrect on the clipboard (SA-31). Forvo's markup is outside
      our control and will change.

## 6. Verification

- [ ] 6.1 Build the extension and run its checks; green before review.
- [ ] 6.2 Load it unpacked and walk `acceptance.md` SA-01 … SA-31, recording
      what was actually observed per criterion. Network-panel criteria must be
      read off real requests, not assumed.
- [ ] 6.3 This change lives in the `hover-translate` submodule, which is its
      own repository (D154). Commit inside the submodule and push it there,
      then commit the updated submodule pointer in `tun`.
- [ ] 6.4 Add to the batch's `OPERATOR-CHECKLIST.md`: the operator must open
      Settings once after updating, because the stored provider selection is
      re-shaped into two per-kind selections and unavailable providers are
      dropped.
