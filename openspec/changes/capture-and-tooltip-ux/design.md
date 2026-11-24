## Context

Design session of 2026-11-24, one package of batch `hover-translate-fixes`,
conducted under D161. Nine backlog items; none dropped. The operator settled
every UI and data-direction question in session; what the builder is left to
decide is listed under **Deferred to the builder** at the end.

Three mockups were produced and clicked through, iterated once each, and are
copied into `mockups/`:

| file | covers |
|---|---|
| `tooltip-redesign.html` | the band-and-chip tooltip, all six cell states, the caption-size proof, band stress, light-surface transplant |
| `inline-popup.html` | the cursor-anchored popup, nine states, and the restyled extension Quick Note page |
| `audio-ux.html` | the recording pill and the Audio tab's slice selector |

## Decisions

### D1 — The tooltip is the extension's own surface, not a caption lookalike

Rejected: keeping the eight `tooltipTheme` fields with `"auto"` removed, and
deriving the size from the video element's width instead of the caption's.

The whole theme surface exists to *mirror YouTube's caption settings* — its
presets are YouTube's own: seven caption fonts including Comic Sans and
cursive, eight saturated colours, five character-edge shadows, sizes
50–400%. Mirroring the captions is what produces the bug being fixed, so
keeping the fields as absolute values would preserve the machinery whose only
purpose is gone, and would require the redesign to survive Comic Sans on
magenta. Video-width scaling was rejected for the same reason in weaker form:
it reintroduces "different size each time", just keyed to a different thing.

Consequence: `useYouTubeSettings`, all eight fields, `TOOLTIP_SETTINGS`, and
`tooltipThemeMigrationsService` are deleted. Customize keeps a single size
control. A stored theme from a previous version is discarded, not migrated —
there is nothing left to migrate it into.

### D2 — Band-and-chip, chosen as a hybrid of two mocked directions

Three directions were mocked (a true table; a provider-dot chip pool; a
language-major band stack). The operator chose the band stack **with the chip
pool's candidate unit, oriented vertically**.

Two sub-decisions fell out of combining them, both resolved toward the fixed
scale:

- **The provider dot is dropped.** It existed in the chip-pool direction
  because chips pooled under a language with nothing naming their source. The
  band's mono gutter names the provider on every row, so the dot encoded
  nothing.
- **Candidate rank is carried by chip fill, not size.** The band direction set
  its lead candidate one step larger; that is a second type size, and the
  decision is one scale with no exceptions. Lead chip 6% white, alternates
  2.8%.

### D3 — One translations block, lifted, not reimplemented

The operator's requirement that the inline popup show "the same as in
translate on hover popup" is taken literally: the same markup and CSS, not a
visually similar second implementation. The block carries its own dark ground
onto the popup's light surface rather than being re-themed, which is what
makes "the same" verifiable rather than a matter of opinion.

This crosses a build boundary: the tooltip lives in `extension/` (content
script, plain TS + vite) and the restyled Quick Note page lives in `popup/`
(React + MUI, its own vite config and `package.json`). The block must
therefore exist somewhere both build units consume. Which mechanism — a
shared source directory, a CSS file copied by `scripts/stage.js`, or a small
package — is the builder's call (see Deferred, T1).

### D4 — Translations are shown, never stored

The operator's instruction, verbatim: *"nothing is sent, but use the same
matrix"*, extended to the Quick Note page as well, which sends them today.

This **reverses** `stabbur-capture`'s requirement that obtained translations
travel with the capture. That requirement was never implemented —
`captureService.ts` sends no `translations` and no `type` — so the delta
removes a scenario the code never satisfied rather than removing working
behaviour. The rationale is division of labour, not cost: stabbur owns
enrichment, and a note whose translations arrived from the extension and a
note whose translations arrived from stabbur's own enrichment are
indistinguishable downstream while having had different review.

D145 and D146 are untouched. The matrix is still every configured pair,
always called, always rendered, in display order, with the local translator
as a transport-failure-only fallback. What changes is where its output goes:
to the operator's eye only.

### D5 — Capture becomes review-then-send, and loses its selection precondition

`Alt+Shift+C` and the context menu no longer send. They open a cursor-anchored
in-page popup, prefilled with the selection, its surrounding block as context,
and the page source. Nothing reaches stabbur until Ctrl+Enter.

The same gesture opens the popup **with nothing selected**, which the current
spec explicitly forbids (*"the operator invokes capture with no text selected
→ no capture is sent"*). That requirement is reversed. The no-selection case
still sends a **capture with the page as source**, not a hand-authored note:
the operator chose provenance-by-default, with the source line clearable if
the page is noise.

The extension popup's Quick Note page stays hand-authored (`origin: manual`,
no source field) — the spec's separation of authoring from capturing survives
as a distinction between the two *surfaces*, which is what it was protecting.

### D6 — The pill is the recording control, not a readout

The largest implementation item in the package, and a reversal of the item as
written in the backlog (which asked only for an indicator).

`Alt+Shift+R` stops starting and stopping a recording and instead **toggles
the pill's visibility**; a context-menu item does the same. The pill carries
one start/stop button and one close button, is collapsible to a nub that
keeps the live dot, persists per tab across navigation, and survives YouTube
fullscreen by re-parenting into `document.fullscreenElement` on
`fullscreenchange` — the trick `tooltipService` already uses, and the only
thing that keeps it painted there.

Three consequences the operator decided explicitly:

- **Close stops and saves** when pressed mid-recording. One click ends a
  take, so the mockup makes that consequence legible before the click.
- **Cross-tab state is real, not per-tab fiction.** A pill opened in tab B
  while tab A records shows tab A's recording and its stop button stops it.
  Starting is refused while another tab records, since only one tab can be
  captured.
- **The popup's Start/Stop stays**, unchanged, because a content script
  cannot exist on `chrome://` pages, the Web Store, or the PDF viewer, and
  the pill would otherwise make recording impossible there.

This moves recording state from a background service polled by the popup into
something the content script drives two-way. The background service remains
the owner of the `tabCapture` stream and the offscreen document; the pill is a
client of it, not a second source of truth.

### D7 — The slice is trimmed before upload

Rejected, against the recommendation given: uploading the full recording and
sending the selection as `audio_sel_ms`, which is the model stabbur was built
for (its `audio_sel_ms` is a range *inside* a wide padded blob, D6 of the
captures design) and which would let the slice be widened later in stabbur's
editor without re-recording.

The operator chose to trim: only the selected bytes are uploaded and
`audio_sel_ms` becomes `[0, sliceLength]`. The padding is discarded
irreversibly on send. Recorded here because it is the one decision in this
package that forecloses a later option, and because stabbur's data model will
now carry ranges that are always full-extent from this client — a reader of
that column should not infer that no client ever sends a real range.

Mitigation, not a reversal: the trim's irreversibility is stated at the point
of decision — on the waveform's hatched remainder, in the slice-duration
pill, in an amber line beside the send button, and inside the button's own
label. The untrimmed recording stays in IndexedDB until the send succeeds.

### D8 — Optional note form in front of a blank send

The operator's instruction was that text be offered but *"not required"*.
Both endpoints reject `""`, so a genuinely textless note would need a stabbur
change; the operator declined one. The resolution: the form is offered, and a
blank text falls back to the existing `"(audio capture)"` placeholder, so the
blank path is unchanged from today and remains the primary button's default
label.

### D9 — Translation is automatic once there is text, and always re-runnable

The operator's instruction: *"keep it, no auto-request on empty note text, so
button should be visible."*

Translations auto-request on a debounce once the text field is non-empty, and
on open when the surface was prefilled from a selection. With no text, nothing
fires — which is why the explicit translate control stays visible and enabled
rather than being dropped as redundant: it is how a just-edited text gets
re-translated without waiting out the debounce. This replaces the mockup's
first answer, which removed the button entirely.

The rule is the same on both surfaces, so the inline popup opened with nothing
selected behaves identically to the Quick Note page opened empty.

### D10 — Source language is a configured value, displayed read-only

The Quick Note page's free-text source-language input is replaced by a
read-only indicator in the surface's bar; changing it means opening Settings.
This aligns the surface with `smia-translation`'s standing requirement that
the source language is configured and not detected, and removes the one place
where a typo could create a note with a bad `source_lang`.

Rejected: a clickable per-note override. There is one learning language; a
per-note override is a setting masquerading as a field.

### D11 — Dismissing the control stops the recording from any tab

Refines D6 against a case the mockup resolved the other way. The mockup made
dismissal in a non-recording tab merely hide that tab's view, reasoning that
stop-and-save should apply only to a capture the tab itself is making. The
operator reversed it: × stops and saves wherever it is pressed.

The reason is the invariant, not the ergonomics. If dismissal in an observer
tab only hides, then a recording whose own tab also has its pill hidden is
running with nothing on screen anywhere — which is the exact failure the pill
exists to prevent, reintroduced through a side door. One rule, no exception.

## Risks

- **Deleting the theme surface discards stored settings.** Any operator with
  a customised tooltip theme loses it. Acceptable: there is one operator, the
  settings being discarded are the cause of the bug, and the replacement is a
  single size control.
- **The pill cannot exist everywhere the key works today.** On `chrome://`
  pages, the Web Store and the PDF viewer, `Alt+Shift+R` will now do nothing
  visible where it used to start a recording. Mitigated by the popup
  fallback; the operator chose this over a key that means two different
  things depending on the page.
- **Trim-before-upload is irreversible** (D7). Mitigated by four coordinated
  warnings, not eliminated.
- **One block, two build units** (D3). If the sharing mechanism is got wrong
  the two surfaces drift, which is precisely the thing the decision exists to
  prevent. Verification is visual and cross-surface, not unit-level.

## Deferred to the builder

Tier-2 decisions the operator explicitly left open. These are choices, not
guesses — record each in `DECISIONS-MADE.md` with one line.

- **T1 — how the band-and-chip block is shared** between `extension/` and
  `popup/` (shared source dir vs. a CSS file copied by `scripts/stage.js` vs.
  a small internal package). Constraint: the two surfaces must be the same
  code, and both build units must stay independently buildable.
- **T2 — the pill's exact persistence store** for "per tab, survives
  navigation" and "position remembered per origin".
- **T3 — whether the pill's cross-tab state is polled** (the existing
  `getTabRecordingStatus` 1s poll) **or pushed**. The mockup assumes the
  existing poll is sufficient.
- **T4 — waveform rendering** in the Audio tab: how the envelope is computed
  and at what resolution, inside a 380–550px column.
- **T5 — the inline popup's isolation mechanism** from host-page CSS (shadow
  root vs. heavily-specified styles). The mockup assumes full isolation.
- **T6 — whether `"none"` remains a selectable note type** in the audio form.
  stabbur has five types and no "none"; the mockup's chip means "send no
  `type` and let the capture endpoint default to `word`". Either implement it
  as that, or drop the chip.
- **T7 — the inline popup's light/dark rule.** The mockup pins dark over
  video surfaces and light over document surfaces; the exact detection is
  open.

## Out of scope, found during design

Raised to Quick Log rather than fixed here:

- YouTube captures set `cueStartMs` and `cueEndMs` to the same
  `currentTimeMs` (`captureService.ts:50-53`), so every video capture's cue
  range is zero-length.
- `captureService` sends no `type`, so every capture defaults to `word`
  server-side regardless of what the content is.
