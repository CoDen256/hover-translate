# Tasks — capture-and-tooltip-ux

Ordered so each group leaves the extension loadable and testable. Group 1
comes first because groups 2 and 4 both consume the block it produces.

## 1. The shared translations block

- [ ] 1.1 Decide and implement how the band-and-chip block is shared between
      `extension/` and `popup/` (design T1). Both build units must stay
      independently buildable; the two surfaces must consume the same code,
      not two copies.
- [ ] 1.2 Build the block: one band per target language, fixed mono provider
      gutter, candidates as vertically stacked chips, rank by chip fill, no
      provider dot, gloss inside its chip on its own line. Absolute `px`
      throughout, one scale.
- [ ] 1.3 Implement every cell state in place: pending, resolved, failed,
      no-match, not-configured, and the single `google (fallback)` row that
      replaces the provider rows when smia is unreachable.
- [ ] 1.4 Verify the block renders correctly on a light host surface as well
      as over video, carrying its own ground either way.

## 2. The tooltip

- [ ] 2.1 Replace `buildMatrixTable` and its `renderCell*` helpers with the
      block from 1.2, keeping the existing per-cell independent request
      dispatch untouched.
- [ ] 2.2 Rewrite `styleTooltip` to apply the extension's own fixed scale and
      surface. Remove every `getComputedStyle` read of the subtitle and every
      use of `getStyleReferenceElement` for styling.
- [ ] 2.3 Delete `useYouTubeSettings`, all eight `tooltipTheme` fields, the
      `TOOLTIP_SETTINGS` presets, and `tooltipThemeMigrationsService`.
      Introduce the single size setting with its default.
- [ ] 2.4 Make a stored legacy `tooltipTheme` load without error, falling back
      to the default size rather than being migrated.
- [ ] 2.5 Reduce the Customize page to the size control; remove the removed
      fields' form rows and their menu items.
- [ ] 2.6 Rewrite `.custom-tooltip` in `styles.css` — drop the `24px`
      baseline and every `em`-relative child size.
- [ ] 2.7 Confirm `positionTooltip`'s clamping still holds with a surface that
      grows downward rather than sideways.

## 3. The note form and its keyboard contract

- [ ] 3.1 Add the keyboard contract to the authoring surface: Ctrl+Enter and
      Cmd+Enter submit from any field, Enter inserts a newline, Escape closes
      without sending.
- [ ] 3.2 Add the optional context field; send it as `examples: [context]`,
      omitting the key entirely when the field is empty or whitespace.
- [ ] 3.3 Stop sending `translations` from the Quick Note page.
- [ ] 3.4 Replace the free-text source-language input with a read-only
      indicator reading from settings (design D10).
- [ ] 3.5 Keep the translate control visible and enabled; auto-request on a
      debounce once the text is non-empty, and never with an empty field
      (design D9).
- [ ] 3.6 Restyle the Quick Note page to the inline popup's design — type
      chips rather than a select, the bar, the micro-labels, the keycap
      footer, and the block from 1.2.
- [ ] 3.7 Add the `_execute_action` command bound to `Alt+N` and make the
      popup open on Quick Note with the text field focused when it fires.

## 4. The inline capture surface

- [ ] 4.1 Build the cursor-anchored in-page surface with the fields, the
      keyboard contract and the design of group 3, plus the source line.
- [ ] 4.2 Decide and implement its isolation from host-page CSS (design T5).
- [ ] 4.3 Position it at the invocation point, not obscuring the selection,
      flipping and clamping so it is never clipped at a viewport edge.
- [ ] 4.4 Implement the collapsed source line expanding to editable url and
      title plus a read-only cue timecode; support clearing it.
- [ ] 4.5 Change `captureCommandService` and `captureContextMenuService` to
      open the surface instead of capturing, and strip the fire-and-forget
      path from `captureService` — keeping its selection, context-extraction
      and `buildSource` logic as the surface's prefill.
- [ ] 4.6 Allow invocation with no selection: empty text and context, source
      still prefilled, still sent as a capture.
- [ ] 4.7 Request translations on open when there is text; show
      `waiting for text` rather than skeletons when there is none; abort
      in-flight requests on dismissal.
- [ ] 4.8 Send no `translations` on the capture.
- [ ] 4.9 Keep the outbox path intact: a capture that cannot be delivered is
      queued with its capture-time id and reported as queued, not sent.
- [ ] 4.10 Resolve the surface's light/dark rule (design T7).

## 5. The recording pill

- [ ] 5.1 Repurpose the `toggle-tab-recording` command to toggle the pill's
      visibility and rename it accordingly; add the context-menu item that
      does the same.
- [ ] 5.2 Build the pill: start/stop, close, collapse-to-nub via the grip,
      corner snapping, the near-black surface, tabular-numeral clock.
- [ ] 5.3 Distinguish idle-never-recorded from idle-after-a-take.
- [ ] 5.4 Re-parent into `document.fullscreenElement` on `fullscreenchange`
      so it survives YouTube fullscreen.
- [ ] 5.5 Keep it clear of the subtitle band and the player's control bar.
- [ ] 5.6 Persist its visibility per tab across navigation and SPA
      transitions, and its position per origin (design T2).
- [ ] 5.7 Drive start and stop from the pill against the existing background
      recorder, which stays the owner of the `tabCapture` stream and the
      offscreen document.
- [ ] 5.8 Report true cross-tab state, naming the recorded tab (design T3).
- [ ] 5.9 Refuse to start while another tab is recording, without
      interrupting or truncating the running recording.
- [ ] 5.10 Make close stop and save from **any** tab (design D11), and make
      the close button's consequence legible before the click.
- [ ] 5.11 Verify no sequence of toggles in any combination of tabs leaves a
      recording running with nothing on screen.
- [ ] 5.12 Leave the popup's Audio-tab Start/Stop unchanged and confirm it
      still works where no content script can run.

## 6. The slice selector and the optional audio note

- [ ] 6.1 Render a waveform for a local recording inside the 380–550px popup
      column (design T4).
- [ ] 6.2 Add drag handles plus numeric in/out fields, defaulting to the full
      extent, showing start, end and duration.
- [ ] 6.3 Play the selection on its own, looping, with the playhead confined
      to it; keep the full recording separately playable.
- [ ] 6.4 Trim to the selection before upload and send
      `audio_sel_ms: [0, sliceLength]`.
- [ ] 6.5 State the trim's irreversibility at the point of send.
- [ ] 6.6 Keep the complete local recording until the send succeeds, so a
      failed send can be re-sliced.
- [ ] 6.7 Add the optional text / type / context form to the send flow,
      falling back to `"(audio capture)"` when the text is blank, and make the
      blank path visibly supported rather than an error.
- [ ] 6.8 Resolve whether a `"none"` type chip exists (design T6).
- [ ] 6.9 Leave "Assign to note…", Discard, the Sent history and the re-home
      section working.

## 7. Close out

- [ ] 7.1 Update `manifest.json` command descriptions for the repurposed
      recording command and the new `Alt+N`; verify Chrome accepts the set.
- [ ] 7.2 Update `CLAUDE.md` and `README.md` where they describe the capture
      gesture, the recording shortcut, or the tooltip's appearance settings.
- [ ] 7.3 Rebuild all three units and re-stage `staging/chrome`.
- [ ] 7.4 Verify every criterion in `acceptance.md` against the running
      extension, by a tester that did not implement it.
