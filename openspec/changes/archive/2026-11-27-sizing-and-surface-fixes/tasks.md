# Tasks — sizing-and-surface-fixes

Group 1 comes first: the scale mechanism is what groups 2 and 5 render
against, and getting the default to render identically to today is the
constraint everything else inherits.

## 1. The scale mechanism

- [x] 1.1 Decide and implement the scale property's derivation (design T1).
      One value per surface; every intermediate size reachable; the default
      must render byte-for-byte as today's 13px / 400px.
- [x] 1.2 Replace the `.tt-size-sm/-md/-lg` blocks
      (`translationsBlock.css:204-242`) with sizes derived from that property.
- [x] 1.3 Make the metrics that are currently fixed derive from it too: the
      `--tt-max` clamp (`buildTranslationsBlock.ts:136`), the `--tt-gut`
      provider gutter (currently never set, so always 52px), the 30px
      language column, and the band padding and gaps.
- [x] 1.4 Do the same for the note surface's own scale in
      `noteSurface.css` — its 9–13.5px type set, its `11px` body padding, and
      the `-11px` negative margins on `.ns-ref` that are coupled to it.
- [x] 1.5 Remove the duplicated `400` width literal: `noteSurface.css:296` and
      `popoverWidth = 400` in `inlineCaptureSurfaceService.ts:359` must read
      one configured value, not two constants.

## 2. The four settings and the Customize page

- [x] 2.1 Replace `TooltipTheme`'s single `size` enum with the four values
      (tooltip text size, tooltip width, note surface text size, note surface
      width) and their defaults in `settings.ts` / `defaultValues.ts`.
- [x] 2.2 Decide and implement the migration from a stored
      `{size: "small"|"medium"|"large"}` and from the pre-Package-1 eight-field
      theme (design T4).
- [x] 2.3 Rebuild the Customize page as four sliders in two labelled groups,
      in the `ns-*` language, with each slider showing its value.
- [x] 2.4 Build the two live previews, driven by the same scale properties the
      real surfaces use — not a reimplementation.
- [x] 2.5 Make reset restore all four defaults and update both previews.
- [x] 2.6 Verify the page at 380px, the narrow end of the popup.
- [x] 2.7 Update the locale strings — the current one promises the setting
      covers "the inline note's translations block", which only becomes true
      in task 3.

## 3. Applying the sizing everywhere the block appears

- [x] 3.1 Apply the tooltip scale where the block is the tooltip
      (`tooltipService.applyTooltipSize`).
- [x] 3.2 Apply the note-surface scale where the block is mounted inside the
      inline capture surface.
- [x] 3.3 Apply it in Quick Note.
- [x] 3.4 Apply it in the audio send form (which gains the block in task 6).
      *Seam left open by group 3: the `.ns-ref .tt` bridging rule plus
      `applyNoteSurfaceSizing()` on the form's `.ns` root is all the audio
      wave needs — nothing further can be done until the form mounts the
      block (task 7.3), and that page is owned by a later wave.*
      *Closed by the audio wave: the send form is its own `.ns` root
      (`AudioNoteForm`) with `applyNoteSurfaceSizing()` applied to it, so the
      block it now mounts is sized through the `.ns-ref .tt` bridge (S11).*
- [x] 3.5 Confirm the caption-size independence still holds at every
      configured size — Package 1's headline fix must not regress.

## 4. The tooltip's header row

- [x] 4.1 Remove the `chead` / `tt-src` row
      (`buildTranslationsBlock.ts:138-142`) and its CSS.
- [x] 4.2 Rehome the `smia unreachable` fallback tag (design T2); it must stay
      visible in the fallback state.
- [x] 4.3 Confirm `positionTooltip`'s measurement and clamping still hold with
      the shorter surface.

## 5. The capture surface's close button

- [x] 5.1 Add the visible dismiss control per
      `capture-and-tooltip-ux/mockups/inline-popup.html:894` (styled
      `:245-251`), keeping Esc working.

## 6. Click to capture

- [x] 6.1 Delete the `leftClickAction` setting, its type, its default, its
      migration, its Settings UI and its locale strings.
- [x] 6.2 Delete both copies of the action switch —
      `tooltipService.ts:352-368` and the inlined duplicate in
      `subtitleCore.ts:48-66`.
- [x] 6.3 Wire a plain click on a hovered word to the capture surface. The
      surface API already takes `{text, context, source, anchorRect,
      cueTimecodeLabel}`; what is missing is a path from `TooltipService` to
      the `InlineCaptureSurfaceService` instance, which is private to
      `CaptureService` — add a message action or a graph-level reference.
- [x] 6.4 Synthesize the clicked word's source with the same video provenance
      a subtitle selection carries, including the cue timecode.
- [x] 6.5 Keep `Shift+click` saving to the local dictionary, preserving the
      existing dedupe and storage shape.
- [x] 6.6 Verify both the direct and the delegated hover handlers reach the new
      click path, and that clicking an unresolved word neither opens an empty
      surface nor saves anything.

## 7. The Audio page

- [x] 7.1 Rebuild the recording section, the local-recording rows and the note
      form on the `ns-*` primitives per
      `capture-and-tooltip-ux/mockups/audio-ux.html` Piece 2, dropping MUI
      there.
- [x] 7.2 Restyle `SliceSelector` to match, keeping the canvas waveform, the
      handles, the numeric fields, the full-extent default, the selection
      preview and the trim warning.
- [x] 7.3 Mount the translations block on the note form and request
      translations for its text as the other two surfaces do, sending none.
- [x] 7.4 Decide whether the structural MUI lists — Sent history, Re-home
      audio — are rebuilt or kept (design T3). *Decided: rebuilt. Leaving them
      as MUI would have left the page reading as two designs stitched
      together, which is the finding being fixed, and the mockup's Sent row
      (check mark + pips + sha256) is a direct replacement for the MUI list.*
- [x] 7.5 Collapse the three independent note-type declarations
      (`AttachAudioPage.tsx:29-36` with six entries, `QuickNotePage.tsx:22-28`
      and `inlineCaptureSurfaceService.ts:29-35` with five) into one shared
      list.
- [x] 7.6 Confirm Start/Stop, Assign to note, Discard, the Sent history and
      Re-home all still work. *Confirmed at the code level: every handler
      (`handleToggleRecording`, `openPicker`, `handleSearch`, `handleAssign`,
      `handleDiscard`, `loadCaptures`, `handleAttach`, the three refreshers)
      is byte-identical to its pre-restyle body, and `handleSend` differs only
      in using the shared `NOTE_TYPE_NONE` sentinel. Clicking them in a real
      browser is 8.4's job.*

## 8. Close out

- [x] 8.1 Fix Package 1's operator checklist path reference: there is no
      `hover-translate/extension/openspec/`, it is
      `hover-translate/openspec/changes/`.
- [x] 8.2 Update `CLAUDE.md` / `README.md` where they describe the click
      action or the tooltip's appearance settings.
- [x] 8.3 Rebuild all three units and re-stage `staging/chrome`.
- [x] 8.4 Verify every criterion in `acceptance.md` against the running
      extension, by a tester that did not implement it. Where automation
      cannot reach a surface, say so per criterion rather than marking it
      passed. *Done: 15 PASS, 0 FAIL, 1 partial (K6, direct path only), 21 NOT
      OBSERVABLE of 37 — the 21 all live on `chrome-extension://` pages, which
      this automation blocks at the scheme level. Five of the passes (S2, S4,
      S7, S8, S9) were verified by injecting the CSS custom properties, so the
      settings-to-surface path is unobserved for every sizing criterion. The
      tester additionally found two defects no criterion covered (the surface
      placed partly off-screen; Escape only dismissing with focus inside),
      both since fixed and NOT re-verified in a browser. H2 is unresolved and
      carries a specific risk — see OPERATOR-CHECKLIST.*
