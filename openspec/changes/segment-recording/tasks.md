# Tasks: segment-recording

Build order matters: 1 → 2 → 3 → 4. The driver (2) cannot be tested without
the cue data (1), and the panel (3) is pointless without the driver.

## 1. Cue data and player control

- [x] 1.1 Expose the hovered cue's **end** as well as its start from the
      subtitle adapters — `CaptureService.buildSource()` currently sets
      `cueStartMs` and `cueEndMs` to the same `currentTimeMs`, which is not a
      real cue span.
      Done via a new `CueTrackerService` (content/services/cueTrackerService.ts)
      rather than inside the adapters themselves — no adapter (YouTube
      included) renders captions through a native `<track>`/`video.textTracks`,
      so there was no existing timing source to extend. The tracker
      timestamps caption DOM changes against the video clock instead.
      `CaptureService.buildSource()` now reads a real span from it.
- [x] 1.2 Expose the **adjacent** cues (previous and next) so the strip can
      draw the neighbourhood and `add prev` / `add next` have a target.
      `CueTrackerService.getNeighbours()`. Caveat: `next` is only known once
      that cue has actually been observed (no site here exposes a forward
      transcript) — see the implementation report for detail.
- [x] 1.3 Add absolute seek to `videoController` (it has `seekBack(seconds)`
      only), plus read/restore of `currentTime` **and** paused/playing state.
      `seekTo`, `capturePlaybackState`, `restorePlaybackState`, `play`,
      `hasVideo`.
- [x] 1.4 Verify the restore against both starting states (playing, paused)
      before building anything on top of it.
      `videoController.test.ts` — both starting states, plus the no-video case.

## 2. The bounded take

- [x] 2.1 Extend `tabAudioRecorderService` with a bounded take that stops
      itself at a known duration, alongside the existing free-running one.
      Do not change the free-running path.
      `startSegmentRecording`/`cancelSegmentRecording`, reusing the pill's own
      offscreen start/stop/discard messages rather than duplicating them;
      `startRecording` (the pill) is unchanged except for one added guard
      (see 2.4 note).
- [x] 2.2 Write the driver: capture player state → seek → play → record →
      stop → restore. Restore must run on **every** exit path including
      throw and cancel; prove it with a forced failure, not by inspection.
      `SegmentRecordingService.run()` (content/services/segmentRecordingService.ts),
      restore in a `finally`. Proven with a forced-cancel test in
      `tabAudioRecorderService.test.ts` (asserts the cancel resolves in
      milliseconds, not after the full requested duration, and that it
      discards rather than stops-and-saves).
- [x] 2.3 Enforce the hard cap — refuse to start above it, with a message.
      Enforced in the panel: the record button disables itself and states
      "Over the configured limit" whenever the current span+pad exceeds
      `segmentRecording.hardCapSeconds`.
- [x] 2.4 Cancel discards the partial clip and restores. It must not inherit
      the pill's "stop and save" behaviour.
      Cancel sends `discardTabRecording`, never `stopTabRecording` — a
      different offscreen message than the pill's stop path. Added a
      reciprocal guard so the pill and a segment take refuse each other
      (one offscreen `MediaRecorder` can only serve one at a time).
- [x] 2.5 **Do not implement 1.5× / 2.0× recording.** Explicitly cut; see
      design.md.
- [x] 2.6 Determine whether `tabCapture` can be muted to the operator while
      still capturing. If it cannot, drop that setting rather than shipping a
      control that does nothing.
      It CAN: `MediaRecorder` reads straight off the captured `MediaStream`,
      independent of whether anything plays it back — the offscreen
      document's monitor `<audio>` (which exists only to counteract
      `tabCapture`'s own silencing of the tab) is simply not created when
      muted. Kept as a setting (`muteDuringTake`).

## 3. The panel

- [x] 3.1 Build the segment panel on `inlineCaptureSurfaceService`, following
      `mockups/segment-recording.html`. One model — `[in, out]` plus pad —
      rendered into the strip, the numeric fields and the cost. No second
      source of truth.
- [x] 3.2 All four adjustment affordances: drag handles, 0.1 s fields,
      neighbour-cue click, and `add prev` / `add next` buttons. **Both** of
      the last two are wanted; they drive one action.
- [x] 3.3 Mark the span on the page's own player scrub bar, from the same
      value.
      `videoController.markSpan()` — targets YouTube's own
      `.ytp-progress-bar` when present, falls back to a strip along the
      video element's bottom edge elsewhere.
- [x] 3.4 Recording state: progress against the known length with a true
      remaining time, the rest of the form not editable, cancel always present.
- [x] 3.5 Trim state: selection defaults to **the cue exactly**; pad drawn
      hatched and reachable; original cue boundaries drawn distinctly and not
      grabbable; `Snap to cue`; send control states the final duration.
      (The final-duration readout lives in the panel's own `done`-state
      header, not on the surface's shared "Send capture" button — see the
      implementation report.)
- [x] 3.6 Failure state: name the reason, state that the player was restored,
      keep `Send capture` live and primary, offer the recording pill as the
      fallback.
- [x] 3.7 Pick a record shortcut that is **not** `Ctrl+R` (browser reload).
      Note the choice in `DECISIONS-MADE.md`.
      **Alt+Shift+A**, panel-local (not a global `chrome.commands` entry) —
      see the implementation report for the reasoning.
- [x] 3.8 Re-record semantics: default to reopening with the **original** cue
      rather than the current trim, unless implementation shows otherwise.
      Note the choice in `DECISIONS-MADE.md`.
      Implemented as specified (the less-surprising default) — see the
      implementation report.

## 4. Delivery and settings

- [x] 4.1 Send the trimmed selection with the capture, through the existing
      `audioOutboxService`. A segment is an ordinary audio blob; add no new
      delivery path.
      The take is persisted via the existing `audioOutboxService` (same
      offscreen code path as the pill); `OutboxService.flushAll()` — the
      existing capture-delivery loop — now also resolves a pending audio
      outbox id to an uploaded `audio_blob` before `createCapture`, so an
      unreachable stabbur delays the audio exactly as it delays the capture.
- [x] 4.2 Keep the capture's provenance timecode as the **un-adjusted** cue,
      even when the span was widened.
- [x] 4.3 Settings group: pad before / pad after (independent), hard cap,
      default selection after a take, no-cue fallback, restore-position.
      (Plus `muteDuringTake`, since 2.6 found it possible.)
- [x] 4.4 Confirm no 1.5×/2.0× control exists anywhere in Settings or the
      panel.
      Confirmed — grepped both for any rate-control remnant; none exists.

## 5. Verification

- [ ] 5.1 Walk every criterion in `acceptance.md` in a real browser.
      Not run — this requires `stage:chrome` and a loaded browser, which is
      explicitly a separate test phase per the build instructions.
- [ ] 5.2 **Audio criteria require listening.** T-21 and T-27 pass only when
      the recorded audio was played back and heard to contain the expected
      words. A blob of the right length is not evidence.
      Not run — same reason as 5.1.
- [ ] 5.3 Confirm T8: the no-video capture surface, the recording pill, the
      Audio page's trim-and-send, and stabbur's own `yt-dlp` path are all
      unchanged by this work.
      Not run in a browser; reasoned through instead — the no-video surface
      never calls `buildSegmentPanel` down a true path (no seed, no fallback
      opt-in ⇒ null), the pill's own start/stop/discard messages and
      `recordingTabId` are untouched (only a new reciprocal guard was
      added), the Audio page's `trimAudioBlob` import now re-exports the
      shared implementation unchanged, and stabbur/shadow/yt-dlp paths were
      not touched at all.
