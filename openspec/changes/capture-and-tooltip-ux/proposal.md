## Why

Nine backlog items from live use of the capture client, triaged into one
package (`tun/batches/hover-translate-fixes/`, D161). They are one package
rather than four because they converge on two surfaces — **the tooltip** and
**the note form** — and the operator's decisions made that convergence
explicit: the inline capture popup renders *the same* translations block as
the hover tooltip, and the extension popup's Quick Note page renders *the
same* form as the inline popup. Splitting them would mean designing one
surface three times.

Four defects and five gaps, all observed in use:

- **The tooltip is a different size every time.** `styleTooltip()` copies the
  caption's computed `font-size` verbatim when `useYouTubeSettings` is true
  (the default), on top of a `24px` baseline in `.custom-tooltip`, and the
  matrix hangs `em` fractions off that — the provider label bottoms out at
  `0.4em`. At 200% captions the tooltip is a wall; at 50% the provider name is
  unreadable. **No requirement in any spec covers the tooltip's presentation**,
  which is why this shipped: there was nothing to violate.
- **The note form has no keyboard path.** `QuickNotePage.tsx` has no
  `onKeyDown` at all; every save is a mouse trip to a button.
- **Captured text is sent before it can be read.** `captureService` fires on
  the key or the context menu and the first the operator sees is a toast
  reporting what was already sent. There is no review step and no way to
  correct a selection that grabbed the wrong boundary.
- **Audio recording is invisible while it runs.** The only indicator is a
  toast at start and the popup's own ticking counter — nothing on the page,
  nothing in fullscreen.
- Gaps: no context field on a hand-authored note; no key to reach the note
  form; no way to capture with nothing selected; no way to send part of a
  recording rather than all of it.

One premise in the backlog is **factually wrong and is not implemented**:
*"when sending audio to stabbur (not attaching to note) … there is no way to
check orphan audios at all."* The audio is not orphaned. `POST /api/captures`
creates the capture and its draft note in one transaction and copies
`audio_blob`/`audio_sel_ms` onto the note (`stabbur/routes/captures.py:105-119`),
so a standalone recording already lands on a `draft` note that claims its
audio — and for that reason never appears in the unattached-captures query
either. The real defect is narrower: the note is titled `"(audio capture)"`,
a placeholder that exists only because both `POST /api/captures` and
`POST /api/notes` reject an empty text (`not body.get(f)` is true for `""`).
The operator's decision is to keep that placeholder as the blank-send
fallback and offer an optional form in front of it.

## What Changes

**The tooltip** (new capability, `tooltip-surface`)

- Every size becomes an absolute `px` on one fixed scale, identical on every
  site and at every caption setting. All inheritance of the page's
  font-family, colour and size is removed, and with it `useYouTubeSettings`,
  all eight `tooltipTheme` fields, their `TOOLTIP_SETTINGS` presets, and
  `tooltipThemeMigrationsService`. Customize keeps one size control.
- The matrix table is replaced by the **band-and-chip** layout: one band per
  target language stacked vertically, a fixed mono provider gutter inside each
  band, each candidate its own chip stacking downward in its provider's row.
  The tooltip grows downward, not sideways.

**The note form** (`stabbur-capture`)

- Ctrl/Cmd+Enter sends from any field; Enter is always a newline; Esc closes.
- An optional `context` field, sent as the note's first example.
- `Alt+N` opens the extension popup on Quick Note.
- The Quick Note page is restyled to the inline popup's design.

**Inline capture** (`stabbur-capture`)

- `Alt+Shift+C` and the context menu stop sending and instead open a
  **cursor-anchored in-page popup**, prefilled, for review. It carries the
  note form's fields plus an editable source line, and auto-requests
  translations on open.
- It opens **with nothing selected** too, which the current spec forbids.
- Translations shown in it are **reference only and are not sent** — which
  also reverses the never-implemented requirement that they travel with the
  capture, in both surfaces.

**Audio** (`stabbur-capture`)

- `Alt+Shift+R` stops being a recording command and becomes a **pill
  visibility toggle**, also reachable from the context menu. The pill is the
  primary recording control: start/stop and close, collapsible, per-tab,
  surviving navigation, showing real cross-tab state, refusing to start when
  another tab is recording, and surviving YouTube fullscreen. The extension
  popup's Start/Stop stays as the fallback where no content script can run.
- A recording can be **sliced before sending**, trimmed to the selection.
- "Send to stabbur" offers an **optional** text/type/context form; blank text
  still sends and still yields `"(audio capture)"`.

## Non-goals

- **No stabbur change.** Every endpoint this needs already exists and already
  accepts every field used. `examples` is accepted by `POST /api/notes`;
  `audio_blob` and `audio_sel_ms` are accepted by both endpoints. The
  textless-note question was raised and the operator chose the placeholder
  fallback precisely so no backend change is required.
- **No change to the translation matrix's semantics.** Every configured
  provider × language pair is still always called and always rendered in
  display order, with the local translator as a transport-failure-only
  fallback. D145 and D146 are untouched; only the presentation changes.
- **Nothing near the device plane.** No `/ota/*`, `/blob/*`,
  `/audio-manifest/*` or `/mjolnir/userdata/*` path is involved (`docs/11`).
- No undo on a sent note, and no "open in stabbur" link from the popup —
  neither affordance exists to link to.
- Not addressed here: that YouTube captures set `cueStartMs` and `cueEndMs`
  to the same value (`captureService.ts:50-53`). Pre-existing, out of scope,
  belongs in Quick Log.
