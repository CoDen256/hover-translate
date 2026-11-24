# Acceptance criteria — capture-and-tooltip-ux

The review contract for the build phase (D161). Every criterion is an
observable end state, confirmed by **looking at the running UI**, by an agent
that did not write the code. Reading the source, or a passing unit test, or a
log line, never satisfies a criterion here.

**Test setup.** The extension is loaded unpacked from `staging/chrome` into a
Chrome profile, driven with claude-in-chrome, with `smia` and `stabbur`
running in dev compose and the extension's backend host and operator token
configured. Where a criterion names a video page, use a YouTube video with
Norwegian subtitles; `nrk.no` serves as the arbitrary-article case. Where a
criterion names stabbur state, verify it in stabbur's own notes browser at
`/stabbur/`, not by reading the extension's optimistic UI.

Each criterion is written so that a failure is a specific observation, not a
judgement call. Where a criterion is inherently visual (the redesign), it is
phrased against a measurable property.

---

## Group 1 — Note popup

### N1 · Ctrl+Enter sends from the text field
With the extension popup open on Quick Note and `komme i vei` typed in the
text field, pressing **Ctrl+Enter** creates the note: within 3 seconds the
form clears, and a note with text `komme i vei` and `origin=manual` is
visible in stabbur's notes browser. No button was clicked.

### N2 · Ctrl+Enter sends from the context field
With text in the text field and the cursor **in the context field**, pressing
**Ctrl+Enter** creates the note. A second note appears in stabbur. The
keystroke did not insert a line break first.

### N3 · Cmd+Enter is accepted equivalently
Pressing **Cmd+Enter** (Meta+Enter) in either field has the same effect as
N1 — the note is created.

### N4 · Enter alone inserts a newline and sends nothing
With the cursor in the context field, pressing **Enter** inserts a line break
visible in the field, the form does not clear, and stabbur's note count is
unchanged 5 seconds later.

### N5 · Escape closes without sending
With text typed, pressing **Escape** closes the surface, and stabbur's note
count is unchanged. Re-opening shows the form, not the abandoned text.

### N6 · Context becomes the note's first example
Creating a note with text `komme i vei` and context
`Vi må komme i vei nå, ellers rekker vi ikke toget.` produces a note whose
**examples array has exactly one element**, equal to that sentence, visible in
stabbur's note editor as the first example.

### N7 · An empty context produces no example
Creating a note with the context field left empty produces a note whose
examples array is **empty** — not a single empty string. stabbur's editor
shows no example row.

### N8 · Context whitespace is not an example
Creating a note with the context field containing only spaces produces a note
with an **empty** examples array.

### N9 · Submitting with no text is refused
With the text field empty and the context field filled, pressing Ctrl+Enter
sends nothing (stabbur's note count unchanged) and the surface shows what is
missing. The surface stays open.

### N10 · Alt+N opens the popup on Quick Note
From an ordinary web page, with the extension popup closed, pressing
**Alt+N** opens the extension popup **on the Quick Note page** — not on
Settings, not on whichever page was last viewed — with the text field focused,
so that typing immediately enters text into it.

### N11 · The Quick Note page carries the new design
The Quick Note page renders with the inline popup's design: the note types are
**selectable chips rather than a dropdown**, and the translations area is the
band-and-chip block (see T7). Side by side with the inline popup, the two
present the same fields in the same visual language.

### N12 · Quick Note no longer sends translations
Translating `komme i vei` on the Quick Note page so that candidates are
visible, then saving, produces a note whose **translations array is empty** in
stabbur's editor.

### N13 · Translation auto-requests only once there is text
With the Quick Note page open and the text field **empty**, no
`POST /smia/translations` request is issued and the translate control is
visible and enabled. Typing `komme i vei` and pausing issues the requests
without the control being pressed. Editing the text to `komme` and activating
the control issues fresh requests immediately, without waiting for the pause.

### N14 · Source language is read-only on the form
The Quick Note page shows the configured source language as a **read-only**
indicator — it cannot be typed into — and a note created from the page carries
that language as its `source_lang` in stabbur. Changing it is possible on the
Settings page and the new value is reflected on the Quick Note page afterwards.

---

## Group 2 — Audio capture

### A1 · The shortcut toggles the pill, not a recording
On an ordinary page with no pill visible, pressing **Alt+Shift+R** makes the
pill appear and **starts no recording** — the pill shows an idle state and no
elapsed time advances. Pressing Alt+Shift+R again hides it. No recording was
created in the Audio tab.

### A2 · The context menu summons the pill
Right-clicking the page shows a menu item for the recording control; choosing
it makes the pill appear, in the same state A1 produced.

### A3 · The pill starts a recording
With the pill visible and idle, activating its **start** control begins
recording: the pill shows a recording state and an elapsed time that advances
by at least 2 seconds over 2 seconds of wall clock.

### A4 · The pill stops, saves, and stays
Activating **stop** while recording ends it and **the pill remains on
screen** in an idle state. The Audio tab lists a new local recording whose
duration matches the elapsed time shown, ±1 second.

### A5 · Idle-after-a-take is distinguishable from never-recorded
The pill's state after A4 is visibly different from its state in A1 — a
tester shown only the two screenshots can say which recording has already
happened.

### A6 · The pill survives YouTube fullscreen
With a recording running on a YouTube page, entering fullscreen leaves the
pill **visible inside the fullscreen view**, with its elapsed time still
advancing. Exiting fullscreen leaves it visible too.

### A7 · The pill clears the subtitle and control bands
With the pill shown over a playing video with subtitles on, the subtitles are
fully readable and the player's own control bar is fully visible — no part of
either is overlapped by the pill.

### A8 · Collapsed still shows that recording is running
Collapsing the pill while recording reduces it to a compact form that still
carries a visible recording indicator. Expanding it restores the elapsed
time, still advancing and still correct.

### A9 · The pill survives navigation within the tab
With the pill shown, navigating to another YouTube video (an SPA transition,
not a full load) leaves the pill shown afterwards. A full page reload also
leaves it shown.

### A10 · A second tab reports the first tab's recording
With tab A recording, summoning the pill in tab B shows it **reporting a
running recording and naming tab A**, not an idle state.

### A11 · Stop from a second tab stops the real recording
Activating stop on tab B's pill in the A10 state ends tab A's recording and
the Audio tab lists it as a local recording.

### A12 · Start is refused while another tab records
With tab A recording, activating start on tab B's pill does **not** begin a
second recording: the surface states that a recording is already running and
names tab A, and tab A's recording continues uninterrupted — its saved
duration covers the whole span, with no gap or truncation at the moment of
the refused start.

### A13 · Close mid-recording stops, saves, and hides
With a recording running, activating **close** ends the recording, the Audio
tab lists it as a local recording of the expected duration, and the pill is
no longer on screen.

### A13b · Close from a non-recording tab also stops and saves
With tab A recording and the pill summoned in tab B, activating **close** on
tab B's pill ends tab A's recording, the Audio tab lists it as a local
recording of the expected duration, and tab B's pill is hidden. Tab A is not
left recording.

### A14 · Close while idle hides and saves nothing
With the pill idle, activating close hides it and adds nothing to the Audio
tab.

### A15 · No recording ever runs with nothing on screen
Starting a recording, then pressing Alt+Shift+R to hide the pill, results in
**either** the recording having stopped and been saved, **or** the pill still
being visible. A state where the elapsed time is still advancing with nothing
on screen does not occur. This holds for every combination of tabs: hiding the
pill in the recording tab, in another tab, or in both, never leaves a
recording running unindicated.

### A16 · The popup's Start/Stop still works where no pill can exist
On `chrome://extensions`, Alt+Shift+R produces no pill. Opening the extension
popup's Audio tab there and activating Start begins a recording — the popup's
own elapsed counter advances — and Stop ends it and lists it as a local
recording.

### A17 · A slice can be selected and its extent is shown
Expanding a local recording of ~12 seconds and adjusting the selection to
roughly 3.1s–7.4s shows a start, an end and a duration, and the displayed
duration equals end minus start.

### A18 · The whole recording is selected by default
Opening a recording for review for the first time shows the selection
covering its full extent, and the displayed slice duration equals the
recording's duration.

### A19 · The slice plays on its own, and the whole recording still plays
Playing the selection plays audio for the slice's duration and stops; the
playhead stays within the selection. The full recording remains separately
playable for its whole duration.

### A20 · Only the slice is sent
Sending a ~4.3 second slice of a ~12.4 second recording creates a note in
stabbur whose attached audio, played from stabbur's own editor, lasts about
4.3 seconds — not 12.4. The note's stored selection range covers the full
extent of the stored audio.

### A21 · The trim consequence is stated at the send
With a selection narrower than the whole recording, the surface states — at
the point where the send is initiated, not only at the top of the panel —
that the remaining audio will not be kept.

### A22 · A failed send leaves the recording sliceable again
With stabbur stopped, sending a slice fails; the **complete** local recording
is still listed in the Audio tab and can be expanded and re-sliced to a
different range.

### A23 · The optional form fills the note
Sending a recording with text `komme i vei` filled in creates a note in
stabbur whose text is `komme i vei` with the audio attached.

### A24 · A blank form still sends
Sending a recording without filling any field succeeds and creates a note in
stabbur titled `(audio capture)` with the audio attached — the behaviour
unchanged from before the form existed.

### A25 · The form reads as optional
On the send surface, it is evident without trial that sending with the fields
empty is a supported outcome: the primary action is available and not
presented as an error state while the fields are blank.

---

## Group 3 — Capture selection

### C1 · Capture no longer sends immediately
Selecting `komme i vei` on an article page and pressing **Alt+Shift+C**
opens a surface in the page and sends **nothing**: stabbur's capture count is
unchanged 5 seconds later.

### C2 · The surface is prefilled from the selection
The surface opened in C1 shows `komme i vei` in its text field and the
selection's surrounding sentence in its context field, both editable.

### C3 · The surface appears at the cursor, in the page
The surface in C1 is rendered **inside the page** — it is captured in a
screenshot of the page, not of the browser's popup — positioned adjacent to
the selection and not covering the selected text itself.

### C4 · It flips near the viewport edge
Invoking capture on a selection near the bottom of the viewport opens the
surface **fully within the viewport**, above the cursor rather than clipped
below it. No part of it is cut off.

### C5 · The context menu opens the same surface
Right-clicking a selection and choosing the capture item opens the same
in-page surface, prefilled identically, and sends nothing.

### C6 · Confirming sends the capture
Pressing **Ctrl+Enter** on the C1 surface creates a capture: within 3 seconds
a note with text `komme i vei`, `origin=capture`, and the page's URL as its
capture source is visible in stabbur.

### C7 · Dismissing sends nothing
Opening the surface and pressing **Escape** sends nothing — stabbur's capture
count is unchanged — and nothing is left in the outbox (the popup's outbox
status shows no pending item).

### C8 · An edited selection is what gets sent
Editing the prefilled text to `komme` before confirming creates a capture
whose text is `komme`, while its capture record's selected text is also
`komme` — the original selection is not resurrected.

### C9 · The source line is collapsed and expands
The surface shows the source as a single line naming the page; activating it
reveals an editable url, an editable title, and — on a video page — a cue
timecode that is **not** editable.

### C10 · An edited source is what gets sent
Editing the url before confirming creates a capture whose stored source url
is the edited value.

### C11 · A cleared source still sends
Clearing the source before confirming still creates a note in stabbur,
carrying no page provenance.

### C12 · A video selection carries its video provenance
Selecting subtitle text on a YouTube video and confirming creates a capture
whose source carries the video identifier and a cue timecode, alongside the
url and title.

### C13 · Capture opens with nothing selected
With **nothing selected** on a page, pressing Alt+Shift+C opens the surface
with **empty** text and context fields and the current page prefilled as its
source. Nothing is sent.

### C14 · A no-selection capture sends as a capture, not a manual note
Typing `komme i vei` into the C13 surface and confirming creates a note with
`origin=capture` whose capture source is the current page — not a note with
`origin=manual`.

### C14b · Translation waits for text, and the control is available
The surface opened in C13 (nothing selected) issues no translation request
while its text field is empty, and its translate control is visible. Typing
text and pausing issues the requests.

### C15 · Translations are requested on open
The surface opened in C1 requests translations **without the operator asking
for them**: pending indicators or results are visible within 2 seconds of the
surface appearing, and the network log shows `POST /smia/translations`
requests issued after the surface opened.

### C16 · Translations are not sent
Confirming a capture whose translations have fully resolved creates a note
whose **translations array is empty** in stabbur's editor, and whose capture
record also carries no translations.

### C17 · No text means no translation request
The surface opened in C13 issues **no** `POST /smia/translations` request and
its translations area states it is waiting for text, rather than showing
pending indicators for requests that were never made.

### C18 · Dismissing aborts in-flight requests
Opening the surface and pressing Escape while translation requests are still
pending results in those requests being aborted — the network log shows them
cancelled, not completed.

### C19 · A queued capture is reported as queued
With stabbur stopped, confirming a capture reports it as queued rather than
sent, and the popup's outbox shows one pending item. Restarting stabbur and
retrying delivers exactly **one** note for it.

### C20 · The surface resists the host page's styling
The surface renders identically on `nrk.no` and on a page with aggressive
global CSS — same fonts, same spacing, same colours — and no page style
bleeds into it.

---

## Group 4 — On-hover popup

### T1 · The tooltip's size does not track the caption size
Hovering the same subtitle word with YouTube's caption size set to **50%**,
then **100%**, then **200%**, produces a tooltip whose rendered text height is
**identical to within 1px** across all three, while the captions behind it
visibly change size. This is the headline fix: a measured computed
`font-size` that differs between the three settings is a failure.

### T2 · The size is the same across sites
The same word hovered on YouTube and on an arbitrary article page produces a
tooltip at the same measured text size.

### T3 · No size is relative to an inherited size
No element inside the tooltip has a computed size derived from an inherited
font size — inspecting the tooltip in DevTools shows absolute units
throughout, and the `0.4em` provider label is gone.

### T4 · No page typography is inherited
Hovering a word in subtitles rendered in a distinctive typeface and colour
produces a tooltip using **neither** — its computed `font-family` and `color`
match the extension's own values, not the caption's.

### T5 · Appearance settings are reduced to size
The Customize page offers a tooltip **size** control and **no** control for
typeface, text colour, background colour, background opacity, text opacity,
text edge style, or adopting the player's caption settings.

### T6 · A stored legacy theme does not break it
Loading the extension over a profile whose storage holds the previous
`tooltipTheme` (with `useYouTubeSettings: true` and `"auto"` values) renders
the tooltip at the default size with the new design, rather than failing to
render or applying a stored typeface.

### T7 · The band-and-chip layout
With two providers and two target languages configured, hovering a word
produces **two bands, one per target language, stacked vertically**; within
each band every configured provider is named once in a gutter, and each
candidate is a discrete chip stacked vertically in its provider's row.

### T8 · A third language grows the tooltip downward
Adding a third target language and hovering the same word produces a third
band below the others, and the tooltip's **width is unchanged**.

### T9 · The 1×1 case is not broken
With one provider and one target language configured, the tooltip shows a
single band that renders completely — no empty gutter, no stray rule, no
header row for a column that does not exist.

### T10 · Uneven candidate counts stay attributable
With a word where one provider returns several candidates and another returns
one, each candidate is its own chip and each sits within its own provider's
row — no chip appears under the wrong provider's gutter label.

### T11 · States are reported in place
Hovering a word while one provider is slow shows the resolved result readable
and the pending one showing a pending indicator **in its own position**, with
the rest of the layout intact. A provider-language failure reports in its own
position while every other result stays displayed.

### T12 · Empty and unconfigured are distinguishable
A result empty because the provider has no entry and a result absent because
the provider is not configured for that language are shown differently from
each other, and neither is shown as an error.

### T13 · The fallback replaces the bands, marked
With `smia` unreachable, hovering a word shows the local fallback's answer
**marked as the fallback**, in place of the provider bands, rather than a
tooltip of failed cells.

### T14 · Long phrases wrap rather than overflow
Hovering a multi-word phrase whose translations are long produces a tooltip
that wraps within its maximum width and is fully visible — not clipped at the
video's edge and not horizontally scrollable.

### T15 · Readable over a bright frame
Hovering a word while the video shows a bright, low-contrast frame produces a
tooltip whose text remains legible against its own ground.

### T16 · Nothing inside is interactive
Moving the pointer onto the tooltip changes nothing within it, and no part of
it scrolls. Moving the pointer through it to a word beneath it still hovers
that word.

### T17 · The same block in both surfaces
The translations block in the inline capture surface and in the hover tooltip
are **visually identical** in layout, typographic scale and state rendering —
compared as two screenshots of the same word's translations, the blocks
differ only in their surrounding surface.

### T18 · The block survives a light host surface
The translations block rendered inside the note surfaces on a light
background keeps the same structure and scale it has over video, and its text
is legible.
