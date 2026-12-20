# Design: capture-reliability

Decisions settled with the operator on 2026-12-20. Tier-2 calls the build
orchestrator may make on its own are marked **builder's judgment**.

## C1 — Normalise on read, do not add another migration

The defect is not that migration 7 is wrong; it is that a one-shot event is
the *only* thing standing between a stored object and code that dereferences
it three levels deep. Adding migration 8 would reproduce the same failure the
next time the shape changes.

`normalizeSettings(stored: unknown): Settings` deep-merges against
`defaultSettings` and is **total** — it accepts `null`, `undefined`, a
pre-v7 object, a partial object, a hand-edited object, and an object from a
future version, and always returns something every reader can dereference.
This is deliberately the same contract `normalizeTooltipTheme()` already
honours for the theme ("a surface never reads a value it cannot render",
sizing-and-surface-fixes S16), and it should read as its sibling.

Applied at **every** read point, with none exempted:

- `stateManager.initializeSettings()` — the content script's initial read
- `stateManager.checkStorageChanges()` — the `storage.onChanged` handler,
  which today assigns `changes.settings.newValue` raw. A write from an older
  copy of the extension reaches this path without passing through any
  migration at all.
- `QuickNotePage`, `AttachAudioPage`, `SettingsPage` — the three bare
  `setSettings(stored)` calls
- `content.ts:85-91` already uses optional chaining for its own read; it is
  folded into the shared helper so there is one shape-tolerance mechanism
  rather than two.

The existing migration stays. It is now an optimisation (it writes the
canonical shape back) rather than the thing correctness depends on.

### Healing is silent

Settled: no banner, no one-time notice, no operator decision. The only
observable guarantee is that nothing is ever blank or dead. A provider the
service no longer offers is already handled by `smia-api-realignment`'s
discovery; this change does not add a second voice for it.

## C2 — The error boundary is a backstop, not the fix

An error boundary around the popup's routed pages turns any future render
throw into a legible message instead of a white box. It is explicitly *not*
the fix for item 11 — C1 is. It is here so that the next unguarded
dereference is reported rather than silent, because "white box" cost a full
triage cycle to diagnose.

**Builder's judgment:** where the boundary sits in the router tree, and what
it renders.

## C3 — Exactly one context-menu item

Chrome renders a single contributed context-menu item flat at top level, and
auto-groups two or more under a submenu named after the extension. The
operator wants the capture action reachable without a submenu hop, so the
extension may contribute only one item.

`recordingPillCommandService` drops its `chrome.contextMenus.create` call and
its `onClicked` listener; `captureContextMenuService` is untouched.
`Alt+Shift+R` continues to toggle the pill, so no capability is lost.

**The builder must confirm this empirically** — load the extension, right-click,
and observe a flat item — rather than trusting the stated Chrome behaviour.
If two items turn out to render flat after all, the operator's preference was
both items ungrouped, and the removal should be reverted.

## C4 — Forvo: the gesture is the fix

`navigator.clipboard.writeText` from a `play` handler has no user activation
and is dropped. Every other part of the design follows from needing a real
button press.

A second cause may be stacked behind the first: the adapter's
`document.addEventListener("play", …, true)` only sees elements that are in
the document, and a detached `new Audio()` never is. **Diagnose before
choosing a mechanism** — this was settled explicitly with the operator as the
first build task. Instrument `forvo.com`, establish whether the `play`
listener fires at all, and only then decide between keeping the existing
correlation listener and intercepting at the source (a page-context shim over
`Audio`/`fetch`). The acceptance criteria below fix the *outcome*; the
mechanism is evidence-led.

### The surface

Anchored beside the clicked row, 332 px, in the shared `ns-*` surface
language, in a shadow root like `inlineCaptureSurfaceService`. It shows the
word, the resolved address (clamped, fully copyable), **Copy**, and **Send to
stabbur**.

- **No contributor name.** Settled: reading Forvo's row markup is what the
  current adapter deliberately refuses to do, and the pointer notch aimed at
  the clicked row already answers "which one is this".
- **One surface at a time.** A second click moves and refills the existing
  surface and aborts any in-flight send — the rule
  `inlineCaptureSurfaceService` already follows.
- **No timer.** It dismisses on Esc, its own control, an outside click, or
  scrolling the row out of view. An address the operator has not copied yet
  must not evaporate.
- **Failure is stated, never silent.** The two hops (fetch from Forvo, upload
  to stabbur) fail differently and are named differently. The address and Copy
  stay live through any send failure.
- **No outbox.** Settled. Every other audio path queues to IndexedDB because
  its bytes exist nowhere else; this audio sits on Forvo's servers behind a
  stable URL, so queuing would duplicate megabytes to save one GET. A send
  attempted while stabbur is down is simply lost work, and Copy is the
  complete recovery.

### Both destinations are kept

The operator uses either path:

1. **Copy the Forvo URL** and paste it into stabbur's note editor, which
   already fetches and attaches a pasted audio link
   (`manual-link-audio-capture`, "Audio can be captured from any pasted
   link"). This works end-to-end today with no stabbur change.
2. **Send to stabbur**, which `POST /blobs` stores content-addressed and
   answers with a sha256. Repeated sends of the same recording land on the
   same hash, so there is no duplicate to worry about.

**Open, to be resolved at build time, not designed around:** stabbur accepts a
pasted *URL*, not a bare hash. Handing the operator the full
`/blob/<sha256>` address rather than a bare hash would make route 2 paste-able
through the same editor affordance as route 1 — but stabbur's link safety
check refuses hosts resolving to private, loopback or link-local addresses,
and stabbur fetching its own blob URL may trip exactly that. **Verify it; do
not assume it.** If refused, show the bare hash and let Copy remain the
complete path — route 1 is unaffected either way, and no criterion below
depends on route 2 being paste-able.

## Rejected

- **A fourth settings migration.** C1's whole argument.
- **A visible "settings were repaired" notice.** Offered; the operator chose
  silent healing.
- **Creating a note or capture from Forvo.** Settled as out of scope — Send
  produces an unattached blob and says so. Noted honestly: `POST /blobs`
  writes a file and returns a hash with **no database row**, so an unattached
  blob is a file nothing lists. This is why the hash gets its own copy control
  rather than being mentioned in passing.
- **Showing the Forvo contributor.** Dropped at the operator's instruction.
- **Record-speed, segment recording, anything touching tab audio.** Item 13,
  a separate package.
