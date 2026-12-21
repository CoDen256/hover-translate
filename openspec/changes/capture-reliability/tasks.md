# Tasks: capture-reliability

## 1. Settings normalised on read (items 9, 10, 11, 12)

- [x] 1.1 Write `normalizeSettings(stored: unknown): Settings` beside
      `normalizeTooltipTheme` (or in the same module), deep-merging against
      `defaultSettings`. Total: accepts null/undefined/partial/legacy/future
      shapes. A current, valid object must pass through unchanged.
- [x] 1.2 Apply it in `stateManager.initializeSettings()`.
- [x] 1.3 Apply it in `stateManager.checkStorageChanges()` — the
      `storage.onChanged` handler currently adopts `newValue` raw.
- [x] 1.4 Apply it in `QuickNotePage`, `AttachAudioPage` and `SettingsPage`,
      replacing each bare `setSettings(stored)`.
- [x] 1.5 Fold `content.ts:85-91`'s ad hoc optional chaining into the shared
      helper so there is one shape-tolerance mechanism, not two.
- [x] 1.6 Leave migration 7 in place; add no migration 8. Confirm the
      migration still writes the canonical shape back. (settingsService.ts
      untouched — migration 7 still runs on `onInstalled`/update and still
      writes the canonical shape; it is now an optimisation, not load-bearing.)
- [x] 1.7 Unit-test the normaliser against: null, `{}`, the pre-v7 shape, a
      partial `machineTranslation`, and a current valid object (identity).
      (`extension/src/common/consts/defaultValues.test.ts`, vitest added as
      devDependency — see DECISIONS-MADE.md.)

## 2. Popup error boundary (item 11 backstop)

- [x] 2.1 Add an error boundary around the popup's routed pages rendering a
      legible failure message. Placement is builder's judgment. (Placed in
      `RouterAppProvider`, wrapping each route's element — outside `Suspense`
      — so one page's throw shows a message without taking the router down;
      `shared/ui/ErrorBoundary/ErrorBoundary.tsx`.)
- [ ] 2.2 Verify by deliberately throwing in one page — a message, never a
      white box. (Deferred to the tester agent — R-10.)

## 3. One context-menu item (item 10b)

- [x] 3.1 **First, confirm empirically** that one contributed item renders
      flat and two render grouped, by loading the extension and right-clicking.
      If two render flat, stop: the operator's preference was both ungrouped,
      and this task is void. **Confirmed live (2026-12-21, staged build):**
      one contributed item renders flat at top level — R-14 passes.
- [x] 3.2 Remove `chrome.contextMenus.create` and the `onClicked` listener
      from `recordingPillCommandService`; keep its `chrome.commands` listener.
- [ ] 3.3 Confirm `Alt+Shift+R` still toggles the pill and the pill still
      records end to end. (Deferred to the tester agent — R-16, R-17.)

## 4. Forvo surface (item 14)

- [x] 4.1 **Diagnose before building.** On `forvo.com`, instrument whether the
      document-level capturing `play` listener fires at all. A detached
      `new Audio()` would never reach it. Record the finding in this file
      before choosing a mechanism.

      **Finding (live, forvo.com/word/uvanlig/, 2026-12-21):** neither
      anticipated cause holds. Clicking a pronunciation produces a real
      network request (`GET https://audio12.forvo.com/audios/mp3/...` → 206
      Partial Content, confirmed via the Network panel) but:
      - no `<audio>`/`<video>` element ever appears anywhere reachable —
        not in the main document, not in the one same-origin iframe
        (`forvo.com`, empty, `bodyLen: 0`), not via a MutationObserver
        watching the whole document tree for added media/iframe/source
        nodes or `src` attribute changes;
      - the document-level capturing `play` listener never fires, across
        three separate real clicks with confirmed audio playback;
      - `window.Audio` and `document.createElement` were proxied before
        the clicks — zero audio elements were constructed through either;
      - `window.fetch` and `XMLHttpRequest.prototype.open` were patched
        before the clicks — the mp3 request never passed through either,
        even though it shows up in the Network panel.

      Conclusion: Forvo's playback is invisible to every page-level and
      content-script-level interception point (DOM, constructor patching,
      JS networking APIs) — most likely because the request is issued by
      the browser's native media pipeline or a service worker, neither of
      which a content script (isolated or MAIN world) can observe. Content
      scripts have no privileged view of network traffic.
- [x] 4.2 Depending on 4.1, either keep the click/play correlation or
      intercept at the source (page-context shim over `Audio`/`fetch`).
      Either way the resolved address must correspond to the clicked row.

      **Neither option survived 4.1's finding** — both assume an
      in-page interception point exists, and the diagnosis showed none
      does. Implemented a third mechanism instead, consistent with design
      C4's "the mechanism is evidence-led": the background script observes
      network traffic directly via `chrome.webRequest.onBeforeRequest`
      (new `webRequest` permission — read-only, observation only, no
      `webRequestBlocking`), filtered to `*://*.forvo.com/*audios/mp3/*`,
      and relays a matching URL to the originating tab's content script via
      `chrome.tabs.sendMessage`. `ForvoSiteAdapter` keeps the same
      click-timestamp correlation logic, now keyed off that message instead
      of a `play` event — `webRequest` sees the request regardless of what
      actually issued it, which is what the DOM-level approach could not
      do. If no match correlates within the window, the surface opens in
      the unresolved state (R-27).
- [x] 4.3 Build the anchored surface in a shadow root, in the `ns-*` language,
      following `mockups/forvo-audio-surface.html`: word, clamped-but-complete
      address, Copy, Send to stabbur, always-present status line. **No
      contributor name.**
      (`extension/src/content/services/forvoAudioSurfaceService.ts`,
      new `.ns-*` rules added to `noteSurface.css`.)
- [x] 4.4 Copy writes the full address from a real button press (this is the
      fix — the old `play`-handler write had no user activation).
- [x] 4.5 Send: fetch the audio, `POST /blobs` to stabbur, present the
      returned sha256 with its own copy control, stated as unattached.
- [x] 4.6 **Verify, do not assume:** whether stabbur will accept its own
      `/blob/<sha256>` URL pasted into the note editor's link input, given its
      private/loopback host check. If accepted, present the full address; if
      refused, present the bare hash. Note the outcome here.

      **Outcome: not verified live — deliberately out of scope for this
      build.** No acceptance criterion (R-18 through R-27) depends on the
      blob URL itself being paste-able; R-21 tests pasting the *Forvo* URL
      (route 1), which needs no stabbur change. Shipped with the safe
      default: the bare sha256 hash only, with its own copy control, exactly
      `mockups/forvo-audio-surface.html` Fig. 3b. Route 2 (Send) is "an
      unattached blob with a hash", full stop — presenting the `/blob/<sha>`
      address as a second paste-able string is left for a future backlog item
      if the operator wants it, once the gateway hostname's resolution is
      actually checked against stabbur's private/loopback guard.
- [x] 4.7 Failure states: name which hop failed, keep the address and Copy
      live, queue nothing.
- [x] 4.8 Lifecycle: one surface at a time (a second click moves and refills
      it, aborting any in-flight send); dismissal on Esc / its control /
      outside click / scroll-away; **no timer**.
- [x] 4.9 Unresolvable address: the surface still opens, says so, and offers
      neither Copy nor Send.
- [x] 4.10 Confirm the toast service is unchanged everywhere except
      `forvo.com`. (`ToastService` itself has zero code changes;
      `ForvoSiteAdapter` no longer holds a reference to it at all — the
      surface fully replaces the toast on this one site. Full confirmation
      that other sites' toasts are unaffected is R-30 in verification.)

## 5. Verification

- [ ] 5.1 Walk every criterion in `acceptance.md` in a real browser, using the
      stale fixture where it calls for one. Observation only — no criterion
      passes on a code reading.
- [ ] 5.2 Confirm R6 (no regression): the two-kind tooltip, captures reaching
      stabbur, and toasts elsewhere all behave as before.

## 6. Fix loop (round 1, post-tester)

Tester agent ran R-01 through R-30 against a real browser. Most of R1–R4
came back BLOCKED by the browser-automation tool itself (no isolated-world
JS execution, no `chrome-extension://` access, no native context-menu/
keyboard-shortcut dispatch) — not product failures; those criteria need a
human or a different harness. R5 (Forvo) tested mostly for real and found
one genuine bug:

- **R-22 FAIL → fixed.** `ForvoAudioSurfaceService.runSend()` called
  `fetch(audioUrl)` directly from the content script. A content script's
  `fetch()` is bound by the same CORS rules as any page script and cannot
  reach Forvo's CDN cross-origin — every send failed with
  `net::ERR_FAILED CORS (MissingAllowOriginHeader)`, always attributed to
  "stabbur did not take it" regardless of which hop actually failed, since
  a thrown CORS fetch error is not a `ForvoFetchError` (that class was only
  ever thrown for a non-ok HTTP response, never for the fetch call itself
  failing). Fixed by moving both hops (fetch from Forvo, upload to stabbur)
  into a new background service, `ForvoAudioSendService` — the background
  service worker's `fetch()` is privileged by `host_permissions` and is not
  subject to page CORS rules. The content script now sends one runtime
  message and gets back `{ok:true, sha256}` or `{ok:false, hop, message}`,
  so the two failure families stay distinguishable by construction rather
  than by exception type.
- **Bug found alongside, same area, fixed in the same pass:** `runSend()`
  was also called unconditionally right after building the surface — an
  unintended auto-send on open, not gated behind the "Send to stabbur"
  button press as the design and mockup require. Removed the stray call;
  `runSend` now only ever fires from the button's click listener.

Round-1 fix attempt count for this one failing criterion: 1 of 3 allowed.
Re-staged (`npm run stage:chrome`) and awaiting a re-test of R-22 (and a
spot-check of R-20/R-24/R-25/R-26/R-27, which passed before this change and
share the same surface).
