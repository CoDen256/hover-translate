## Why

Six findings from the operator's manual pass over `capture-and-tooltip-ux`,
raised 2026-11-26 — the live-testing loop D161 exists to produce. Package 2 of
batch `hover-translate-fixes`.

Three are **gaps against that change's own accepted contract**, not new
requests:

- **The inline popup has no close button.** It was in the mockup the operator
  approved — `mockups/inline-popup.html:894`, styled at `:245-251` — and was
  not implemented. The shipped surface exits only on Esc
  (`inlineCaptureSurfaceService.ts:317-339`): no button, no click-outside, no
  blur. The acceptance criteria asked only that Escape dismiss (C7), so
  nothing caught it.
- **The size setting does not reach the note surfaces it claims to size.** Its
  own locale string reads "The size of the translation tooltip **and the
  inline note's translations block**", but `tt-size-*` is applied only in
  `tooltipService.applyTooltipSize` (`tooltipService.ts:143-146`). The inline
  capture popup and Quick Note both mount `createTranslationsBlock` with no
  size class, so both are pinned at the `.tt` base of 13px and the setting is
  inert there.
- **The Audio page was never restyled.** `capture-and-tooltip-ux` gave it a
  slice selector and an optional note form but left it 100% MUI, while Quick
  Note was rebuilt with zero MUI on the `ns-*` primitives. Its own approved
  mockup (`mockups/audio-ux.html`, Piece 2) was not followed. The criterion
  that should have caught this, N11, named only the Quick Note page — a
  design-phase miss, not a build-phase one.

Three are genuine follow-on decisions:

- **Three named sizes are not enough granularity,** and they are the wrong
  shape of control: `translationsBlock.css:204-242` hard-codes seven font
  sizes per step across three class blocks, so "a bit bigger" is unavailable
  by construction.
- **Both surfaces are too small, and font size alone cannot fix it.** Every
  width and metric is fixed independently of the size classes: the tooltip
  clamps at 400px for a single word and 520px for a phrase
  (`buildTranslationsBlock.ts:136`), its provider gutter is a permanent 52px
  (`--tt-gut` is never set) and its language column 30px; the inline popup is
  400px hard-coded **twice** — `noteSurface.css:296` and `popoverWidth = 400`
  in the positioning math (`inlineCaptureSurfaceService.ts:359`). Raising the
  type scale today makes text bigger inside an unchanged box.
- **Left-clicking a subtitle word saves to the local dictionary** rather than
  opening the capture surface (`leftClickAction` defaults to
  `save-to-dictionary`, `defaultValues.ts:10`), which is a destination the
  ecosystem no longer uses for new content.

A seventh item was raised in session and settled: **the tooltip repeats the
hovered word in a header row** (`.tt-chead` / `.tt-src`,
`buildTranslationsBlock.ts:138-142`), which is redundant when the cursor is on
that word.

## What Changes

**Sizing becomes four sliders over two independent surface groups**
(`tooltip-surface`)

- `tooltipTheme`'s single `size` enum is replaced by four values: a text size
  (11–32px) and a width (320–900px) for the **tooltip**, and the same pair for
  the **note surfaces**. Defaults 13px / 400px, matching today's rendering.
- The three `.tt-size-sm/-md/-lg` class blocks become **scale custom
  properties**, so every intermediate value is reachable and widths and
  metrics scale with the type rather than staying fixed.
- The sizing is applied to the translations block **wherever it appears** —
  tooltip, inline capture popup, Quick Note — making the setting's existing
  promise true.
- Customize gains live previews of both surfaces that re-render as the sliders
  move.

**The tooltip loses its header row** (`tooltip-surface`)

- The row repeating the hovered word is removed. The `smia unreachable`
  fallback tag that shares that row needs a new home (design T2).

**The inline popup gains a close button** (`stabbur-capture`)

- A visible dismiss control, as the approved mockup specified. Esc continues
  to work.

**Left-click captures; Shift+click saves to the dictionary**
(`stabbur-capture`)

- A click on a hovered subtitle word opens the capture surface prefilled with
  that word, exactly as selecting it and invoking capture would.
- `leftClickAction` is **deleted**, and with it its `copy-original` and
  `copy-translation` options — there would be no control left to select them.
  The dictionary survives as `Shift+click`, so both gestures are always
  available with no setting to configure.

**The Audio page is rebuilt in the design language** (no spec delta)

- Restyled onto the `ns-*` primitives per its approved mockup, and its
  optional note form gains the translations block, so all three
  note-authoring surfaces are genuinely identical in what they show.

## Non-goals

- **No stabbur change**, again. Nothing here touches an endpoint or a field.
- **No change to the band-and-chip layout itself** beyond removing the header
  row and letting its metrics scale. D145/D146 and the one-block rule (D3 of
  `capture-and-tooltip-ux`) stand.
- **Nothing near the device plane** (`docs/11`).
- The local dictionary and the Dictionary page are **not** retired; only the
  default click gesture moves off them.
- Not addressed: the two defects already raised to Quick Log from Package 1
  (zero-length YouTube cue ranges; captures sending no `type`). Also not
  addressed: `leftClickAction`'s switch is **duplicated** in
  `subtitleCore.ts:48-66` as well as `tooltipService.ts:352-368`; deleting the
  setting removes both copies, but the duplication pattern itself is left
  alone.
