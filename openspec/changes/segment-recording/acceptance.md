# Acceptance: segment-recording

Setup: dev compose with stabbur running and reachable from the browser; the
extension built and loaded unpacked in Chrome with its backend host and
credentials configured; a YouTube video with Norwegian subtitles, played to a
point where a cue is on screen.

Every criterion is observed **in the browser** — the panel, the player, the
clipboard, the Network panel, and the audio that actually arrives in stabbur.
Never by reading source, and never by trusting a success log. In particular,
**a criterion about audio passes only when the audio was played back and
heard to contain the expected words** — a blob of the right length is not
evidence.

## T1 — the panel appears, seeded from the cue

- **T-01** Click a word in a YouTube subtitle. The inline capture surface
  opens and carries a **segment panel** showing a span and a wall-clock cost.
- **T-02** The span shown equals the hovered cue's start and end, widened by
  the configured pad on each side. Cross-check against the cue's own timing
  (the surface's read-only provenance line shows the un-padded cue).
- **T-03** The player's own scrub bar is marked with the same span the panel
  shows — the two agree.
- **T-04** The record control states the wall-clock cost it will incur (e.g.
  "5.8s of playback"), and that number equals the span's length.
- **T-05** On a page with no subtitles, or where no cue is known, the panel
  behaves per the configured fallback — by default it is **not shown**, and
  the capture surface is otherwise exactly as it is today.

## T2 — adjustment before the take

- **T-06** Drag the in handle. The span readout, the cost, and the player's
  scrub mark all change together; none lags or disagrees.
- **T-07** Press the out field's `▲`. The out point moves by exactly 0.1 s.
- **T-08** Press `add next`. The segment's out point extends to the end of the
  **next subtitle cue**, and the cost rises accordingly.
- **T-09** Click the next cue's block on the strip directly. It produces the
  **same** result as T-08.
- **T-10** Press a different pad chip. The hatched shoulders resize, the total
  cost changes, and the cue portion of the span does not move.
- **T-11** Press `Reset to cue`. The segment returns exactly to the hovered
  cue's own boundaries.
- **T-12** Extend the segment repeatedly past the configured hard cap. The
  panel **refuses to start a take** above the cap and says so, rather than
  committing to the long recording.

## T3 — the take itself

- **T-13** Press record. The player **seeks to the segment start** and plays —
  observe the scrub position jump.
- **T-14** While recording, the panel shows progress against the known length
  with a true decreasing remaining-time, not an indeterminate spinner. The
  rest of the capture form is not editable.
- **T-15** The take **stops on its own** at the segment end. The operator
  presses nothing to stop it.
- **T-16** Immediately after the take, the player is back at the position it
  was at before the record was pressed, **and** in the same paused/playing
  state. Verify both, from both starting states: once while playing, once
  while paused.
- **T-17** Press record, then **Cancel** mid-take. The take is discarded (no
  clip appears), and the player is restored exactly as in T-16.
- **T-18** The wall-clock time the take actually took matches the cost the
  control stated, within a second.

## T4 — the recorded clip

- **T-19** After a take, the clip appears on a trim bar whose total length is
  the padded span, with the **selection defaulting to the cue exactly** — not
  to the whole clip.
- **T-20** The original cue boundaries are drawn distinctly from the trim
  handles and **cannot be dragged**.
- **T-21** Play the selection. The audio heard is the subtitle line that was
  captured — the right words, from the right moment in the video.
- **T-22** Drag the out handle outward into the pad. It moves, the duration
  rises, and **no new recording is triggered** — the audio was already there.
- **T-23** Drag a handle to the far end of the pad. It stops at the end of the
  recorded clip; the bar does not permit selecting audio that was never
  captured.
- **T-24** Press `Snap to cue` after straying. The selection returns exactly
  to the cue boundaries.
- **T-25** The send control states the final selected duration, and that
  number matches the trim selection.

## T5 — it reaches stabbur

- **T-26** Press send. The capture arrives in stabbur as a draft note with its
  text and provenance, **and** with audio attached.
- **T-27** Play that audio **in stabbur**. It is the trimmed selection — the
  expected words — not the full padded clip and not silence.
- **T-28** The note's provenance timecode is the **un-adjusted original cue**,
  even if the segment was widened before recording. Adjusting the segment must
  not rewrite what the page proved.
- **T-29** Stop stabbur, then send. The capture queues in the existing outbox
  and is delivered once stabbur returns — a segment is an ordinary audio blob
  and offline is not a new case.
- **T-30** Send a capture with **no** audio recorded. It arrives as it always
  did; audio is strictly additive.

## T6 — settings

- **T-31** Change the before-pad and after-pad to different values. Open a new
  capture: the panel's span is asymmetric accordingly.
- **T-32** Set the default selection after a take to `cue + pad`. Record: the
  selection now covers the whole clip. Set it back: the selection is the cue.
- **T-33** Turn off restore-position. Record: the player is left at the
  segment end rather than returned. Turn it back on and confirm T-16 again.
- **T-34** There is **no** control offering 1.5× or 2.0× recording anywhere in
  Settings or the panel. It was explicitly cut.

## T7 — failure

- **T-35** On a page where tab capture is refused (a DRM-protected stream is
  the reliable case; otherwise hold the capture with another extension), press
  record. The panel reports the failure and names a reason.
- **T-36** After that failure, **the player is still at its original position
  and play state** — the panel says so and the player agrees.
- **T-37** After that failure, `Send capture` is still live and still sends the
  note without audio. The failure cost no text.
- **T-38** The manual recording pill still works on that same page via
  `Alt+Shift+R`, independently of the failed automated take.

## T8 — no regression

- **T-39** The inline capture surface on a page with no video behaves exactly
  as before this change.
- **T-40** The recording pill's free-running start/stop, its fullscreen
  survival, and the Audio page's existing trim-and-send all behave as before.
- **T-41** stabbur's own `yt-dlp` paths are untouched — paste a YouTube link
  with a timecode into stabbur's note editor and confirm that path still
  behaves as it did (pass or fail as before; this change must not have
  altered it).
