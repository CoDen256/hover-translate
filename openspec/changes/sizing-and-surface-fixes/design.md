## Context

Design session of 2026-11-26, package 2 of batch `hover-translate-fixes`,
under D161. Six items, none dropped. Every item is about a surface that
`capture-and-tooltip-ux` built or touched; that change is archived, so this one
is free to modify its output.

One mockup was produced and clicked through, for the only genuinely new UI —
`mockups/sizing-controls.html`, the Customize page's four sliders with live
previews. The other five items are either "build what the already-approved
mockup shows" (close button, Audio page) or a deletion (header row,
`leftClickAction`), so they are specified against the existing `mockups/` of
`capture-and-tooltip-ux` rather than re-mocked.

Three things the mockup settled that the spec deltas assume:

- **The previews are uniformly scaled down** with `transform: scale()` inside
  a well, with the factor printed beneath them (`900px · 40%`), rather than
  shown in a scroll well. A scroll well would hide exactly the right-hand
  chips that the width slider exists to reveal; scaling preserves the ratio
  between type size and width, which is the only thing the four sliders tune.
- **T2 is answered**: the `smia unreachable` tag moves out of the deleted
  header into a new status strip *below* the last band, present only in the
  fallback state. The builder may still choose otherwise, but this is the
  mocked and reviewed answer.
- **The scale is `var(--tt-scale, 1)` / `var(--ns-scale, 1)` with px bases
  inside `calc()`**, so every rendered size stays an absolute px — which is
  what keeps `tooltip-surface`'s "no size is relative to an inherited one"
  requirement satisfied while still making one value drive the whole surface.
  The nested block in a note surface takes `--ns-scale`, and that single
  inheritance is what makes the setting reach Quick Note and the capture
  popup at all.

## Decisions

### D1 — Four sliders, two independent surface groups

Rejected: one slider governing everything, and a finer-grained enum.

The tooltip and the note surfaces are read under different conditions — the
tooltip at a distance over video, the popups up close while typing — so one
value cannot serve both. A finer enum was rejected because the problem is not
the number of steps but that a step is a *class block*: each of
`.tt-size-sm/-md/-lg` hard-codes seven font sizes
(`translationsBlock.css:204-242`), so adding steps multiplies the hard-coding
instead of removing it.

The four values: tooltip text size (11–32px), tooltip width (320–900px), note
surface text size (11–32px), note surface width (320–900px). Defaults 13px /
400px throughout, which is what both surfaces render at today — so an operator
who never touches the sliders sees no change.

**Width is its own slider, not derived from the size.** The operator was
offered derivation and chose explicit control. The consequence is that a large
scale in a narrow box is reachable and will wrap badly; that is accepted as the
cost of control, and the live preview is what makes it visible before it is
saved.

### D2 — A scale custom property, not class variants

The implementation shape is the decision here, because it is what makes every
intermediate value reachable: the size classes are replaced by a single scale
property per surface that every size derives from, and the widths and metrics
derive from it too.

This is what the mockup demonstrates rather than simulates — it drives its
previews from `--tt-scale` / `--ns-scale` and a width property, so the
mockup *is* the specification of the mechanism. Exactly how the derivation is
expressed (one multiplier against a base, or a computed value per element) is
the builder's call (T1): what is settled is that it is one value per surface,
not an enumeration.

Consequence, deliberately accepted: the fixed metrics that today do not move
with the size classes must now move — the 400/520px tooltip clamp
(`buildTranslationsBlock.ts:136`), the 52px provider gutter (`--tt-gut`, never
set today), the 30px language column, and the band padding. Otherwise a larger
scale produces taller, narrower-feeling output, which is the thing the
operator described as "too small" in the first place.

### D3 — The sizing reaches the block wherever it appears

The setting's locale string already promises this; the code never delivered it.
Making it true is the fix, not a feature. The one-block rule from
`capture-and-tooltip-ux` D3 means there is exactly one place to apply it.

The note-surface group governs the block **inside** the note surfaces, so a
single operator value sizes the inline popup's own chrome and its nested
translations block together. The tooltip group governs the block when it is
the tooltip. One block, two contexts, two values.

### D4 — The tooltip's header row is removed

Operator's words: *"the hover translation tooltip should not display the
selected text atop, its already clear"*. Correct — the cursor is on the word,
and the subtitle is directly behind the tooltip.

This is not a pure deletion: `chead` also hosts the `smia unreachable`
fallback tag (`buildTranslationsBlock.ts:166-167`), which must survive the
removal. Where it goes is T2. Constraint: it must remain visible in the
fallback state, and the fallback must still read as *the local translator
answered because smia could not be reached*, which is a requirement
`smia-translation` already carries.

The note surfaces are unaffected — their own bar already names the surface, and
the text being translated is in the text field above the block.

### D5 — Click captures, Shift+click saves, and the setting is deleted

Operator's words: *"When pressed on the subtitle it should always open the
same popup with the selected subtitle just as i would select the text
normally, not send it to dictionary by default"* — and, offered the choice,
they chose to drop `leftClickAction` entirely rather than add a fifth option
to it.

So: a click on a hovered word opens the capture surface prefilled with that
word; `Shift+click` saves to the local dictionary as the click does today.
Both gestures always available, no setting to configure.

`copy-original` and `copy-translation` go with the setting. The operator
confirmed this explicitly. The dictionary itself and the Dictionary page are
untouched — only the *default* click destination moves.

Implementation note, not a decision: the surface API already accepts this.
`InlineCaptureSurfaceService.open(prefill, onConfirm)` takes
`{text, context, source, anchorRect, cueTimecodeLabel}`
(`inlineCaptureSurfaceService.ts:14-20, 46`), so it can be opened with an
arbitrary word and a synthesized source without touching a DOM selection. What
is missing is a path from the tooltip to that service: the instance is private
to `CaptureService` (`captureService.ts:22`) and `TooltipService` holds no
reference to it. The source for a clicked word should carry the same video
provenance a subtitle selection carries today, including the cue timecode.

The switch being deleted exists **twice** — `tooltipService.ts:352-368` and an
inlined duplicate in `subtitleCore.ts:48-66`. Both go.

### D6 — The close button is built as the approved mockup specified

Not a new design decision; a gap being closed. `mockups/inline-popup.html:894`
(`<button class="pop__x">esc</button>`, styled `:245-251`) is the contract.
Esc continues to work alongside it.

### D7 — The Audio page is rebuilt, and gains the translations block

Operator's words: *"the audio page of the popup extension looks nothing like
the mockup this should be redone"*. The mockup is
`capture-and-tooltip-ux/mockups/audio-ux.html` Piece 2, already approved and
never implemented.

The operator additionally chose to put the **translations block** on its
optional note form, which no mockup showed — so all three note-authoring
surfaces (Quick Note, inline capture, audio send) show the same fields *and*
the same translations. That is a genuine extension of the one-block rule to a
third surface, and it means the audio send form must request translations the
same way the other two do.

Scope of the restyle: the note form and the slice selector must move onto the
`ns-*` primitives. Whether the page's structural MUI lists — the Sent history
and the Re-home section — are also rebuilt is T3; the operator asked for a
full restyle, so the default is yes, but they are the parts with no mockup and
the least visual conflict.

One drift to fix while here: the note-type list is declared **three times
independently** — `AttachAudioPage.tsx:29-36` (six entries, including
`"none"`), `QuickNotePage.tsx:22-28` and `inlineCaptureSurfaceService.ts:29-35`
(five each). Three surfaces sharing a design should share the list.

## Risks

- **Four sliders can produce bad combinations** (D1). A 32px scale in a 320px
  box wraps badly. Mitigated by the live preview, not prevented. Accepted
  deliberately in exchange for explicit control.
- **Scaling the metrics changes the tooltip's proportions at the default too,
  if done carelessly.** The default must still render as it does today —
  13px / 400px — or this change silently restyles a surface the operator just
  approved. This is the one place where "no visible change" is the correct
  outcome.
- **Deleting `leftClickAction` removes two working features** (`copy-original`,
  `copy-translation`). Operator-confirmed, and the dictionary survives on a
  modifier.
- **A click now triggers a network fan-out.** Opening the capture surface
  auto-requests translations, so a click on a word costs N provider requests
  where today it costs a local storage write. The hover that preceded the
  click will usually have cached them (`translationCore`'s LRU), but not
  always.
- **The Audio page restyle is the largest item** and has no acceptance
  criteria from a mockup for its MUI-list sections; T3 is where that
  uncertainty lives.

## Deferred to the builder

- **T1 — the scale property's exact derivation.** One multiplier against a
  base scale, or a computed px per element. Constraint: one value per surface,
  every intermediate value reachable, and the default must render identically
  to today.
- **T2 — where the `smia unreachable` tag goes** once the header row is
  removed. It must stay visible in the fallback state.
- **T3 — whether the Audio page's structural MUI lists** (Sent history,
  Re-home audio) are rebuilt on `ns-*` primitives or left as they are. The
  operator asked for a full restyle; these are the sections no mockup covers.
- **T4 — how the four new settings migrate** over a stored
  `tooltipTheme: {size: "small"|"medium"|"large"}`. Package 1's precedent
  (`settingsService.ts:77-82`) discards an unrecognised shape rather than
  migrating it; mapping the three old steps onto their px equivalents
  (11/13/16) is also defensible.

## Out of scope, found during design

- The operator checklist from Package 1 references
  `hover-translate/extension/openspec/changes/...`. There is no
  `extension/openspec/`; the path is `hover-translate/openspec/changes/`.
  Harmless, but the checklist is wrong where an operator would go looking.
