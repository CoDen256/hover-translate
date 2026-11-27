# Acceptance criteria — sizing-and-surface-fixes

The review contract for the build phase (D161). Every criterion is an
observable end state, confirmed by **looking at the running UI**, by an agent
that did not write the code. Reading the source, or a passing unit test, or a
log line, never satisfies a criterion here.

**Test setup.** The extension is loaded unpacked from `staging/chrome` into a
Chrome profile, with `smia` and `stabbur` running in dev compose and the
extension's backend host and operator token configured in Settings. A YouTube
video with Norwegian subtitles serves as the video case; `nrk.no` as the
article case. Where a criterion names stabbur state, verify it in stabbur's own
notes browser at `/stabbur/`.

**Note on Package 1's blocked criteria.** Package 1's build could not drive
`chrome-extension://` pages or real OS-level shortcuts, which left N1–N14,
A16–A25 and C1–C20 unverified. This package touches those same surfaces. If
the same automation limits recur, say so explicitly per criterion rather than
marking it passed — a criterion that could not be observed is not a criterion
that passed.

---

## Group 1 — Sizing

### S1 · Four controls exist, and nothing else
The Customize page shows a text size and a width control for the **tooltip**
and a text size and a width control for the **note surfaces** — four controls.
No control for typeface, text colour, background colour, background opacity,
text opacity, or edge style is present, and no Small/Medium/Large select
remains anywhere.

### S2 · Intermediate sizes are reachable
Setting the tooltip text size to a value between the old steps — e.g. **14px**,
between the former Medium (13px) and Large (16px) — and hovering a word
produces a tooltip whose measured computed `font-size` is **14px**, not 13 or
16. The value did not snap.

### S3 · The default renders exactly as it did before
With the settings untouched (or after a reset), the tooltip's measured base
`font-size` is **13px** and its clamp is **400px** for a single hovered word,
and the inline capture popup is **400px** wide with a **13px** base — the same
values the surfaces had before this change. This is the one criterion where
"no visible difference" is the pass.

### S4 · The range's ends render completely
At the **minimum** (11px / 320px) and at the **maximum** (32px / 900px), for
each surface in turn: the surface renders with nothing clipped, nothing
overlapping, no text cut off at an edge, and no horizontal scrollbar on the
surface itself.

### S5 · Text size and width move independently
Increasing the tooltip's width from 400px to 700px while leaving its text size
alone produces a tooltip measured at **700px** maximum width whose base
`font-size` is still **13px**. Then increasing the text size to 20px while
leaving the width alone produces a tooltip still clamped at **700px** whose
base is **20px**.

### S6 · The two surface groups are independent
Changing the **tooltip** text size to 20px and then opening the inline capture
popup shows the popup's translations block still at the **note-surface** size,
not 20px. Changing the **note surface** text size to 20px and hovering a word
shows the tooltip still at its own size.

### S7 · Internal metrics scale with the text
At a tooltip text size of 24px, the provider gutter and the language column
are measurably **wider** than at 13px, and the band padding is larger — the
glyphs did not grow inside unchanged columns. At 13px, those metrics measure
their original 52px gutter and 30px language column.

### S8 · The width is a limit, not a minimum
With the tooltip width set to 900px, hovering a single short word produces a
tooltip **narrower than 900px** — sized to its content. Hovering a long phrase
produces one that uses more of the available width, up to 900px.

### S9 · The sizing reaches the inline capture popup
Setting the note-surface text size to 20px and opening the inline capture
popup shows its **translations block** rendering at 20px — the block inside the
popup, not only the popup's own fields. This is the gap: before this change the
setting had no effect here at all.

### S10 · The sizing reaches Quick Note
Setting the note-surface text size to 20px and opening the Quick Note page
shows its translations block rendering at 20px.

### S11 · The sizing reaches the audio send form
Setting the note-surface text size to 20px and opening the Audio tab's
recording-send form shows its translations block rendering at 20px.

### S12 · The caption-size independence still holds
With the tooltip at any configured size, simulating the player's caption
font-size at 50%, 100% and 200% leaves the tooltip's measured computed
`font-size` **unchanged across all three** — Package 1's headline fix is not
regressed by making the size configurable.

### S13 · The live preview tracks the controls
Moving a size or width control updates the preview beside it to show that
value, without opening the real surface. The preview's measured text size
matches the control's value.

### S14 · A bad combination is visible in the preview
Setting a large text size (e.g. 32px) together with a narrow width (320px)
shows the resulting cramped wrapping **in the preview**, before the surface is
used in anger.

### S15 · Reset restores all four defaults
Activating the reset affordance returns all four values to their defaults
(13px / 400px for both surfaces), the previews update to match, and a
subsequently hovered word renders at 13px.

### S16 · A stored legacy size loads without breaking
Loading the extension over a profile whose storage holds
`tooltipTheme: {size: "large"}` — and separately, one holding the pre-Package-1
eight-field theme — renders both surfaces at a defined size with no error in
the console and no unstyled output.

---

## Group 2 — The tooltip's header row

### H1 · The hovered word is not repeated in the tooltip
Hovering `komme` in a subtitle produces a tooltip whose topmost content is its
**first language band** — the word `komme` does not appear inside the tooltip
above the translations.

### H2 · The fallback is still reported
With `smia` unreachable, hovering a word produces a tooltip that still
indicates **the local fallback produced this result** — the indication survived
the removal of the row that used to carry it, and is visible without
interaction.

### H3 · Nothing else about the layout changed
With the header row gone, the band-and-chip layout is otherwise unchanged: one
band per target language, mono provider gutter, candidates as vertically
stacked chips, states reported in place.

---

## Group 3 — The selection popup's close button

### X1 · A visible close control exists
The inline capture popup, when open, shows a dismiss control **without**
hovering, scrolling or expanding anything — visible in a screenshot of the
popup at rest.

### X2 · The control dismisses without sending
Opening the popup on a selection and activating the close control closes it,
sends nothing (stabbur's capture count unchanged 5 seconds later), and leaves
nothing pending in the popup's outbox status.

### X3 · Escape still works
Opening the popup and pressing **Escape** closes it exactly as the control
does, sending nothing.

---

## Group 4 — Click to capture

### K1 · Clicking a hovered subtitle word opens the capture surface
Hovering `komme` in a subtitle until its tooltip resolves, then **left-clicking
it**, opens the inline capture surface prefilled with `komme`. Nothing is sent.

### K2 · Nothing is added to the dictionary by a plain click
After K1, the Dictionary page shows **no new entry** for `komme`, and
`chrome.storage.local`'s `savedTranslations` is unchanged in length.

### K3 · The clicked word carries full video provenance
Confirming the surface opened in K1 creates a capture whose source carries the
**video identifier, cue timecode, url and title** — the same provenance that
selecting that word and invoking capture produces. Compare the two captures in
stabbur: their source shapes match.

### K4 · Shift+click saves to the dictionary
**Shift+clicking** a hovered word adds it to the local dictionary — the
Dictionary page shows the new entry with its translation — and **no capture
surface opens**.

### K5 · No setting governs the click
The Settings page shows **no** "on left click" control, and no option for
copy-original or copy-translation exists anywhere in the UI.

### K6 · Clicking works on both hover strategies
K1 holds on a site using the direct hover handler **and** on a site using the
delegated (document-level) handler — the click path was not wired to only one
of them.

### K7 · Clicking an unresolved word does not misfire
Clicking a word whose translations have not yet resolved either opens the
capture surface prefilled with that word, or does nothing — it does not open an
empty surface, and it does not save anything to the dictionary.

---

## Group 5 — The Audio page

### D1 · The page uses the design language, not MUI
The Audio tab renders with the `ns-*` design language: a bar with the mono
wordmark, mono micro-label field labels, `ns-chip` note types with pressed
state, `ns-btn` buttons, and a keycap footer. Placed side by side with the
Quick Note page in a screenshot, the two read as the same design — not as two
different pages.

### D2 · The note form carries the translations block
The recording-send form shows the **band-and-chip translations block**, which
it did not have before. With text in its text field, translations are requested
and render into that block.

### D3 · All three note surfaces match
Screenshots of the Quick Note page, the inline capture popup and the Audio
tab's send form show the same fields, the same note-type chips, the same
translations presentation, and the same keyboard footer — differing only in
that the capture surface carries a source line and the audio form carries the
recording's waveform.

### D4 · The slice selector survived the restyle
Expanding a local recording still shows a waveform with drag handles and
numeric in/out fields; the selection still defaults to the full extent; the
selection still plays on its own; and the trim warning is still present at the
point of send.

### D5 · Sending still works, filled and blank
Sending a slice with text `komme i vei` creates a note in stabbur with that
text and the audio attached. Sending one with every field blank creates a note
titled `(audio capture)` with the audio attached.

### D6 · Translations are still not stored
Sending a recording whose translations have resolved creates a note whose
**translations array is empty** in stabbur's editor.

### D7 · The remaining sections still function
Start/Stop recording still works from the page; "Assign to note…" still
attaches a recording to an existing draft note; Discard still removes a local
recording; the Sent history still lists sent recordings with their sha256; and
the Re-home section still attaches an unattached capture's audio to a chosen
note.

### D8 · One note-type list
The note types offered on the Quick Note page, the inline capture popup and
the audio send form are the **same list** — a type present on one is present on
all three, with no surface offering an extra or missing one.
