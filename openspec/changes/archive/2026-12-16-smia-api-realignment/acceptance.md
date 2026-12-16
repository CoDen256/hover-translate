# Acceptance: smia-api-realignment

Setup: dev compose with smia and stabbur running and reachable from the
browser, the extension built and loaded unpacked in Chrome, and its backend
host and credentials configured. A Norwegian page to hover words on, and
`forvo.com` reachable.

Every criterion is observed in the browser — the extension's Settings, the
tooltip over a real page, the clipboard, or the Network panel showing what was
actually sent. Not by reading source.

## SA1 — providers come from the service

- **SA-01** Open Settings. The translation providers offered are exactly
  `google` and `bing`; `deepl`, `dictcc_static` and `dictcc_api` are NOT
  offered as translation providers. Before this change all five were offered
  and three of them 400ed on every lookup.
- **SA-02** The dictionary providers offered are exactly `ordbokene`,
  `dictcc_api`, `dictcc_static`, `lexin`, `kaikki` and `google`.
- **SA-03** With a previously-stored selection containing `deepl`, open
  Settings: `deepl` is shown as no longer available, and after saving it is
  gone from the stored selection and never appears in a request again.
- **SA-04** Stop smia, then open Settings. The existing provider selection is
  still shown and is NOT emptied; the inability to list providers is reported.
  Restart smia and confirm the selection survived intact.
- **SA-05** In the Network panel, confirm the provider listing is fetched from
  the service rather than read from a bundled list — there is a request for it.

## SA2/SA3 — two kinds, and requests the service accepts

- **SA-06** With both kinds enabled, hover a Norwegian word (e.g. `hygge`).
  In the Network panel: the translation requests carry `query`, `lang_from`
  and `lang_to`, and **every request returns 200** — no 400 anywhere. Before
  this change every one of them was a 400.
- **SA-07** The dictionary requests go to the dictionary endpoint with its own
  body, and also return 200. No request carries a field that endpoint refuses.
- **SA-08** Select `google` in **both** kinds and hover a word. Both requests
  are made, and the tooltip shows **two distinct `google` rows** — the machine
  rendering and the dictionary entry — neither overwriting the other.
- **SA-09** Hover the same word again (cache hit). Still two distinct `google`
  results; one did not replace the other in the cache.
- **SA-10** Disable the dictionary kind. Hover a word: no dictionary request
  is made, and the tooltip is identical to its pre-change appearance.
- **SA-11** Disable the translation kind instead. Hover a word: no translation
  request is made, and only dictionary results appear.
- **SA-12** Disable both. Hovering reports that nothing is configured — it
  does not show an empty surface that reads as a failure.
- **SA-13** Give the two kinds different target languages (e.g. translation →
  `de`, dictionary → `nb` + `en`). Each kind is requested only for its own
  languages; no cross-product of the two sets is requested.

## SA4 — the tooltip, minimally changed

- **SA-14** Hover a word with both kinds answering. Each result row carries a
  small coloured dot before the provider name: blue for machine, yellow for
  dictionary.
- **SA-15** The dot carries **no letters**, and there is **no legend, heading
  or section** anywhere in the tooltip explaining it.
- **SA-16** A dictionary candidate shows its part of speech and gender in that
  candidate's own gloss line, subordinate to the term — in the existing gloss
  presentation, not a new line or a new element.
- **SA-17** A machine-translation candidate shows no part of speech and no
  gender, and no placeholder stands in for one.
- **SA-18** **The tooltip does not display the hovered word.** No word
  header, no IPA line. (The mockup's early draft showed one; it contradicts
  `tooltip-surface` and must not appear.)
- **SA-19** **The tooltip has no buttons.** No `Capture`, no `Forvo`, no
  footer controls. The only footer that appears is the existing
  service-unreachable strip.
- **SA-20** With the dictionary kind disabled, compare the tooltip against a
  pre-change build on the same word: band structure, chip styling, sizing,
  spacing and colours are unchanged.
- **SA-21** Change the configured tooltip text size and width. The dot and the
  gloss scale with everything else — nothing is pinned at a fixed pixel size.

## SA5 — the dead stabbur surface is gone, the live one still works

- **SA-22** Capture a selection from a page. The capture reaches stabbur and
  a draft note appears in stabbur's note list, exactly as before this change.
- **SA-23** Capture a selection **with context text**. The note's Unsorted
  tray in stabbur holds the context sentence — the live path is unaffected by
  the type realignment.
- **SA-24** Capture with stabbur stopped, then restart it. The queued capture
  is delivered and creates exactly one note (the outbox path is untouched).
- **SA-25** Record page audio and send it with a capture. The audio arrives
  and plays from the note in stabbur.
- **SA-26** `grep` the built bundle for `lemma` and for `"examples"` as a note
  field: neither appears in the stabbur request shape any more.

## SA6 — the Forvo audio address

- **SA-27** Open a Forvo word page with several recordings. Click the
  **second** recording. It plays, and the clipboard holds **that** recording's
  audio address — not the first one's. Paste it into the address bar and
  confirm it plays that recording.
- **SA-28** Click the third recording. The clipboard now holds the third's
  address. Repeat once more to confirm it tracks the click rather than
  latching.
- **SA-29** A brief confirmation appears on copy and disappears on its own
  without interaction.
- **SA-30** The Forvo page's own layout is unchanged: no copy button has been
  injected, no row has shifted position, and the page looks as it does with
  the extension disabled.
- **SA-31** On a Forvo page whose markup the adapter cannot read a recording
  address from (simulate by pointing the adapter at a page with no player),
  the operator is told the address could not be determined, and the clipboard
  is not given something incorrect.
