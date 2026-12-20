## Why

Four of the five symptoms in this package trace to **one** defect, and the
fifth has been broken since it shipped.

**Items 9, 10, 11 and 12 are one bug.** `smia-api-realignment` (archived
2026-12-16) reshaped stored settings from `providers[]` / `targetLanguages[]`
into `machineTranslation{}` / `dictionary{}`. That reshape happens in exactly
one place — a one-shot `chrome.runtime.onInstalled` → `"update"` migration in
`settingsService.ts:40` — and nothing else ever repairs the shape. Every
reader then dereferences it unguarded:

| reader | site | reported as |
|---|---|---|
| `tooltipService` — `state.settings.machineTranslation.enabled` | `tooltipService.ts:104-106` | item 9, item 12 — throws on every hover, so no tooltip ever appears |
| `inlineCaptureSurfaceService` — `...machineTranslation.providers.length` | `:237` | item 10 — the capture surface renders nothing |
| `QuickNotePage` — `settings.machineTranslation.providers.length` | `:82` | item 11 — the React render throws, leaving a white box |

`stateManager.initializeSettings()` assigns the stored object raw
(`settings ? this.settings = settings : defaultSettings`) with no merge, its
`storage.onChanged` handler does the same, and `QuickNotePage` /
`AttachAudioPage` each do a bare `setSettings(stored)`. So whenever the
migration does not land — an unpacked reload that missed the event, a
settings object synced from another profile, a stale `settingsVersion` —
all four surfaces die at once and silently. That is exactly the reported
symptom set.

A migration is an **event you can miss**. The codebase already knows the
better pattern and uses it one line away: `normalizeTooltipTheme()` normalises
*any* stored theme shape on **every read**, explicitly so that "a surface never
reads a value it cannot render". Settings got a migration instead.

**Item 14 (Forvo) has never worked.** `ForvoSiteAdapter.attachAudioLinkCapture`
calls `navigator.clipboard.writeText` from inside a `play` event handler.
Chrome permits a clipboard write only from a handler the user caused, and a
media `play` event is not one — so the write is dropped and nothing happens,
exactly as reported. A second, independent cause is likely stacked behind it:
the adapter listens for `play` at the document level, but a detached
`new Audio()` never enters the DOM and so never reaches a document listener.

**Item 10 also carries a small UI ask.** The extension contributes two
context-menu items (`Capture selection to stabbur…` and `Show/hide recording
control`). Chrome renders a single contributed item flat at top level but
auto-groups two or more under a submenu named after the extension — so the
operator's "right-click → HoverTranslate capture" is reachable only by
contributing exactly one item.

## What Changes

- **Stored settings are normalised on read, not migrated on an event.** One
  shared `normalizeSettings()` deep-merges any stored shape against
  `defaultSettings` and is applied at *every* read point:
  `stateManager.initializeSettings`, the `storage.onChanged` handler, and the
  three popup pages that currently do a bare `setSettings(stored)`. The
  existing migration stays, but stops being load-bearing. Healing is silent —
  no banner, no operator decision.
- **The popup gains an error boundary**, so a surface can never again render
  as a white box: a render failure shows what failed instead of nothing.
- **The `Show/hide recording control` context-menu item is removed**, leaving
  the extension contributing exactly one item, which Chrome renders flat.
  `Alt+Shift+R` continues to toggle the pill — the capability is unchanged,
  only its menu entry is gone.
- **Forvo's silent clipboard write becomes a small anchored surface.** On
  clicking a pronunciation, a surface appears beside that row showing the word
  and the resolved audio address, with a **Copy** button and a **Send to
  stabbur** button. The operator's click on a button *is* the user gesture that
  makes the clipboard write legal — that is the fix; the surface is what makes
  it possible. Send posts the audio to stabbur's existing blob endpoint and
  reports the resulting sha256. Failure is stated in the surface, never silent.

## Capabilities

### New Capabilities

- `settings-resilience`: any stored settings shape resolves to a renderable
  shape at every read, and no surface renders blank because of one.

### Modified Capabilities

- `forvo-audio-link`: obtaining a pronunciation's audio address happens through
  an anchored surface with explicit Copy and Send actions, replacing a
  fire-and-forget clipboard write that cannot legally succeed.
- `stabbur-capture`: the extension contributes exactly one context-menu item.

## Non-goals

- **No change to the settings schema or its version.** This change makes the
  *reading* of settings total; it does not reshape what is stored.
- **No new audio pipeline.** Recording a video segment in the browser is item
  13, a separate package and a separate change (`segment-recording`).
- **No stabbur change.** Send uses `POST /blobs`, which already exists.

## Impact

- `extension/src/common/consts/defaultValues.ts` or a new sibling — the shared
  `normalizeSettings()`
- `extension/src/content/state/stateManager.ts` — both read paths
- `popup/src/pages/QuickNotePage`, `AttachAudioPage`, `SettingsPage` — the bare
  `setSettings(stored)` calls
- `popup/src/app/` — the error boundary
- `extension/src/background/services/recordingPillCommandService.ts` — the
  removed menu item
- `extension/src/common/adapters/ForvoSiteAdapter.ts` and a new content-script
  surface alongside `inlineCaptureSurfaceService`

## Provenance

Batch `refurbishing-fixes`, package *hover-translate & capture reliability*
(Quick Log items 9, 10, 11, 12, 14). Designed with the operator 2026-12-20
against `mockups/forvo-audio-surface.html`.
