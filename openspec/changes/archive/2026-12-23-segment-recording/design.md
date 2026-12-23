# Design: segment-recording

Decisions settled with the operator on 2026-12-20 against
`mockups/segment-recording.html`. Tier-2 calls the build orchestrator may
make on its own are marked **builder's judgment**.

## S1 — Why the browser can do this at all

`yt-dlp` cannot run in an extension, and nothing in this change pretends
otherwise. What makes a browser-side path viable is that the extension
already captures tab audio through an offscreen document, already trims and
sends it, and already drives the page's video element. The only new thing is
a bounded driver over those parts.

The trade is explicit: **real time**. A six-second segment costs six seconds.
That is acceptable because the thing it replaces downloads an entire video
first and frequently fails. It is also why the cost is shown on the control
before it is spent, and why progress runs against a known length.

## S2 — One model: `[in, out]` plus a pad

The panel stores nothing but the segment's in and out points in page time,
plus the pad. Everything visible — the strip, the numeric fields, the cost on
the record button — is that one value rendered three times, so the readouts
cannot disagree.

Seeded from the hovered subtitle cue, which the adapter already knows.

### Adjustment: four affordances, deliberately

The operator asked for this to be "adjustable and configurable easily", so
the redundancy is intentional and was confirmed:

- **drag handles** on a strip drawn to scale — coarse and fast
- **0.1 s timecode fields** with `▲▼` — drag gets you close, the fields land it
- **clicking an adjacent cue** drawn on the strip, which swallows it whole
- **`add prev` / `add next` buttons** doing the same thing explicitly

The last two overlap. Keeping both was settled: the buttons are discoverable,
the strip click is fast once known, and they drive one action.

The strip shows the cue's **neighbourhood**, not a bare range, so
extend-by-cue is a target the operator can see rather than a button whose
effect must be imagined.

## S3 — The pad is recorded and not selected

This is the load-bearing call. Because recording is real-time, widening after
a take means a second take; trimming is free. So:

- record `[in − pad_before, out + pad_after]`
- default the selection, after the take, to **the cue exactly**
- draw the pad hatched, reachable by dragging a handle outward

Subtitle cues routinely clip a final consonant or start a beat late, and the
common repair is "give me 300 ms more at the end" — one drag inside audio
already captured. Selecting the pad by default would invert this, making the
operator trim down on every capture to avoid the rare case.

The **original cue boundaries** are marked distinctly from the trim handles
(amber, dashed, labelled, no grab area). They are the one thing on the bar
that cannot move, because they are the fact the page proved.

## S4 — The player is restored

Read `currentTime` and paused/playing **before** the seek; reassert both on
**every** exit path — success, cancel, and failure. A failed take that
silently left the video forty seconds back would be a worse bug than the one
being fixed, so the failure state states the restore explicitly.

Cancel discards the partial clip and restores. It deliberately does **not**
inherit the recording pill's "stop and save" meaning: half a word is a trap,
not a feature.

## S5 — Settings

Pad split into before and after, because clipped endings are an end-of-cue
problem and a symmetric-only control cannot express `0.5 s / 1.5 s`. A hard
cap per take is the one safety rail — it is what stops `add next` pressed five
times from committing the operator to a forty-second wait.

The panel's own pad chips remain symmetric for brevity; asymmetry lives in
Settings. Accepted as drawn.

## S6 — Failure

Tab capture refuses for ordinary, unfixable reasons: DRM-protected streams,
another extension holding the capture, no sound yet. The failure is confined
to the panel; `Send capture` stays live and primary, because a capture with
no audio is the behaviour that already ships and audio is strictly additive.

The offered escape hatch is the existing recording pill, which works on some
pages where the automation refuses.

**Builder's judgment:** whether a second refusal on the same page collapses
the panel to a single muted line for that page's lifetime, as the mockup
suggests.

## Rejected

- **Faster-than-real-time recording (1.5× / 2.0×).** Drawn in the mockup and
  cut by the operator. Tab capture records what the element plays, so the
  clip lands pitch-shifted; for a pronunciation note that is unusable, and
  resampling it back is real audio work for a few saved seconds. Do not ship
  the control.
- **Showing the contributor / parsing more of the page than needed.** Out of
  scope here.
- **Removing stabbur's `yt-dlp` path.** See the proposal's non-goals; the
  root change `ytdlp-client-unification` is live in that code.
- **A pre-roll preview.** Previewing the span costs the same wall clock as
  recording it, so it buys nothing.

## Open for the builder

- **`Ctrl+R` collides with the browser's reload** and must not be the
  record shortcut. Pick another chord. **Builder's judgment.**
- **Re-record semantics.** The mockup reopens the pre-take panel using the
  current trim as the new cue span, which quietly overwrites the displayed cue
  while the read-only provenance keeps the original. Not settled with the
  operator. Default to the **less surprising** reading — reopen with the
  original cue, leaving provenance and display in agreement — unless the
  implementation shows that to be clearly worse. **Builder's judgment**; note
  the choice in `DECISIONS-MADE.md`.
- Whether `tabCapture` can be muted to the operator while still capturing the
  stream (drawn as a setting). If it cannot, drop the setting rather than
  shipping one that does nothing.
