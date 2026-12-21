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

- [ ] 3.1 **First, confirm empirically** that one contributed item renders
      flat and two render grouped, by loading the extension and right-clicking.
      If two render flat, stop: the operator's preference was both ungrouped,
      and this task is void. (Deferred to the browser verification pass —
      R-14 covers this directly; code below proceeds on the stated Chrome
      behaviour and is reverted if R-14 disproves it.)
- [x] 3.2 Remove `chrome.contextMenus.create` and the `onClicked` listener
      from `recordingPillCommandService`; keep its `chrome.commands` listener.
- [ ] 3.3 Confirm `Alt+Shift+R` still toggles the pill and the pill still
      records end to end. (Deferred to the tester agent — R-16, R-17.)

## 4. Forvo surface (item 14)

- [ ] 4.1 **Diagnose before building.** On `forvo.com`, instrument whether the
      document-level capturing `play` listener fires at all. A detached
      `new Audio()` would never reach it. Record the finding in this file
      before choosing a mechanism.
- [ ] 4.2 Depending on 4.1, either keep the click/play correlation or
      intercept at the source (page-context shim over `Audio`/`fetch`).
      Either way the resolved address must correspond to the clicked row.
- [ ] 4.3 Build the anchored surface in a shadow root, in the `ns-*` language,
      following `mockups/forvo-audio-surface.html`: word, clamped-but-complete
      address, Copy, Send to stabbur, always-present status line. **No
      contributor name.**
- [ ] 4.4 Copy writes the full address from a real button press (this is the
      fix — the old `play`-handler write had no user activation).
- [ ] 4.5 Send: fetch the audio, `POST /blobs` to stabbur, present the
      returned sha256 with its own copy control, stated as unattached.
- [ ] 4.6 **Verify, do not assume:** whether stabbur will accept its own
      `/blob/<sha256>` URL pasted into the note editor's link input, given its
      private/loopback host check. If accepted, present the full address; if
      refused, present the bare hash. Note the outcome here.
- [ ] 4.7 Failure states: name which hop failed, keep the address and Copy
      live, queue nothing.
- [ ] 4.8 Lifecycle: one surface at a time (a second click moves and refills
      it, aborting any in-flight send); dismissal on Esc / its control /
      outside click / scroll-away; **no timer**.
- [ ] 4.9 Unresolvable address: the surface still opens, says so, and offers
      neither Copy nor Send.
- [ ] 4.10 Confirm the toast service is unchanged everywhere except
      `forvo.com`.

## 5. Verification

- [ ] 5.1 Walk every criterion in `acceptance.md` in a real browser, using the
      stale fixture where it calls for one. Observation only — no criterion
      passes on a code reading.
- [ ] 5.2 Confirm R6 (no regression): the two-kind tooltip, captures reaching
      stabbur, and toasts elsewhere all behave as before.
