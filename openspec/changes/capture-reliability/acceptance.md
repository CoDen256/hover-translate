# Acceptance: capture-reliability

Setup: dev compose with smia and stabbur running and reachable from the
browser; the extension built and loaded unpacked in Chrome with its backend
host and credentials configured; a Norwegian page with subtitles (YouTube) to
hover; `forvo.com` reachable.

Every criterion is observed **in the browser** — the rendered surface, the
DevTools console, the Network panel, the clipboard, the right-click menu.
Never by reading source and never by trusting a log line that claims success.

## The stale-shape fixture

Several criteria below need a *pre-change* stored settings object. Produce it
once, from the DevTools console on any page with the content script loaded:

```js
chrome.storage.sync.set({
  settings: { sourceLanguageCode: "nb", providers: ["google"], targetLanguages: ["en"] },
  settingsVersion: 6,
});
```

This is the exact shape the field is in when the migration did not land. Call
it **the stale fixture**. Reload the page (not the extension) after setting it
— reloading the extension would fire the migration and destroy the fixture.

## R1 — items 9 and 12: the tooltip survives any stored shape

- **R-01** With the stale fixture in place, hover a word in a YouTube
  subtitle. **The tooltip appears and renders results.** Before this change it
  never appeared at all.
- **R-02** During R-01 the DevTools console shows **no**
  `TypeError: Cannot read properties of undefined (reading 'enabled')` and no
  other uncaught exception from the content script.
- **R-03** With the stale fixture, hover a word on an ordinary (non-video)
  Norwegian web page. The tooltip appears there too.
- **R-04** Set `chrome.storage.sync.set({ settings: null })` and reload the
  page. Hovering still produces a tooltip — rendered from defaults, not an
  error.
- **R-05** Set `settings` to `{"machineTranslation": {"enabled": true}}` (a
  partial object missing `providers` and `targetLanguages` entirely) and
  reload. Hovering produces a tooltip; the missing fields resolved to
  defaults rather than throwing.
- **R-06** With a *current, valid* settings object, hover a word. The tooltip
  is **identical** to its pre-change appearance — normalising a valid object
  changed nothing.

## R2 — item 11: the popup never shows a white box

- **R-07** With the stale fixture, open the extension popup and click
  **Note**. **The Quick Note page renders its form.** Before this change it
  was a blank white box.
- **R-08** During R-07 the popup's own DevTools console shows no uncaught
  render exception.
- **R-09** With the stale fixture, open the **Audio** page and the
  **Settings** page. Both render their contents; neither is blank.
- **R-10** Deliberately break a page's render (e.g. temporarily throw in one
  page component). The popup shows a legible error message naming that
  something failed — **not** a white box. This proves the error boundary, not
  the normaliser.

## R3 — item 10a: the capture surface renders

- **R-11** With the stale fixture, select text on a page and press
  `Alt+Shift+C`. **The inline capture surface appears, prefilled with the
  selected text.** Before this change nothing was displayed.
- **R-12** During R-11 the translations block inside the surface renders its
  grid (cells may show errors or "waiting"; the grid itself must be present,
  not absent).
- **R-13** Right-click a selection and choose the capture item. The same
  surface appears, prefilled identically.

## R4 — item 10b: exactly one context-menu item, rendered flat

- **R-14** Right-click on an ordinary page. The extension contributes
  **exactly one** entry, reading as the capture action, and it is **at the top
  level of the context menu** — not inside a submenu named after the
  extension. Before this change there were two, nested under a group.
- **R-15** `Show/hide recording control` does **not** appear anywhere in the
  context menu, on a selection or on a bare page.
- **R-16** Press `Alt+Shift+R` on a page. The recording pill still toggles —
  removing the menu entry removed no capability.
- **R-17** The recording pill, once shown, still starts and stops a recording
  and still delivers it to the Audio page.

## R5 — item 14: Forvo gives up its audio address

- **R-18** Open a Forvo word page (e.g. `forvo.com/word/uvanlig/`) and click a
  pronunciation. **A surface appears beside the clicked row** showing the word
  and the resolved audio address. Before this change nothing appeared.
- **R-19** The surface shows **no contributor name** — the word alone
  identifies it, and the surface is anchored to the row that was clicked.
- **R-20** Press **Copy**. Paste into any text field: **the full audio URL is
  on the clipboard**, not truncated to what was visible. Before this change
  the clipboard was untouched.
- **R-21** Paste that URL into stabbur's note-editor audio-from-link input and
  submit. The audio is fetched and attached to the note, playable there. This
  is the end-to-end path the feature exists for.
- **R-22** Press **Send to stabbur**. The surface reports success and shows a
  sha256. `GET /blob/<that sha256>` against stabbur returns the audio.
- **R-23** Press Send a second time on the same pronunciation. The **same**
  sha256 comes back — content-addressing makes a repeat send harmless.
- **R-24** Stop stabbur, then press Send. The surface states that the send
  failed and names which hop failed; **the address and the Copy button remain
  live**, and Copy still works. Nothing is queued for later retry.
- **R-25** Click a second pronunciation while the first surface is open.
  **One** surface exists, moved to the second row and refilled with the second
  address. Two surfaces are never on screen at once.
- **R-26** Press `Esc`. The surface closes. It does **not** close on its own
  after any amount of waiting — confirm by leaving it open for 30 seconds.
- **R-27** On a pronunciation whose address genuinely cannot be resolved, the
  surface still opens and says so, and offers no Copy or Send button (both
  would lie). If no such pronunciation can be found on Forvo, simulate the
  unresolved path and observe the same state.

## R6 — no regression in what already worked

- **R-28** With a current, valid settings object and both lookup kinds
  enabled, hover a word: the two-kind tooltip from `smia-api-realignment`
  behaves exactly as before — coloured dots, both kinds' rows, no 400s in the
  Network panel.
- **R-29** A capture sent from the inline surface still arrives in stabbur as
  a draft note with its provenance.
- **R-30** The toast service still shows toasts for keyboard-shortcut captures
  and recording start/stop — the Forvo surface replaced the toast only on
  `forvo.com`.
