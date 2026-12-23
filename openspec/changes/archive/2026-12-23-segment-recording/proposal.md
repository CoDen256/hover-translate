## Why

Attaching a YouTube moment's audio to a capture means stabbur shelling out to
`yt-dlp` server-side: it downloads far more than the wanted seconds, and it
spends most of its effort losing a fight with YouTube's bot check. The
operator's report is simply that it is "very long and very difficult".

The operator's instinct was to move `yt-dlp` into the extension. That is not
possible — `yt-dlp` is a Python program and nothing runs it in a browser. But
the instinct is right for a better reason than the one it was based on: **the
extension already owns every piece of a browser-side audio path and is
missing only the automation.**

| piece | where it already is |
|---|---|
| tab audio capture, via an offscreen document | `tabAudioRecorderService` (199 lines) |
| a start/stop control that survives fullscreen | `recordingPillService` |
| trim and send-to-stabbur | `AttachAudioPage`'s slice selector |
| retrying delivery | `audioOutboxService` |
| reading, seeking and playing the page's video | `videoController` |
| the cue's own start and end | the subtitle adapters |

What does not exist is a driver that says: seek there, record exactly this
long, stop, put the player back. The operator described it precisely — *"open
page on this second, press start and then press stop"*, automated.

A six-second clip then costs six seconds of real-time playback, against
`yt-dlp` downloading a whole video and negotiating a bot check first.

## What Changes

- **A "record this segment" control on the inline capture surface.** The
  surface already opens on a click or selection and already carries the cue
  timecode and the page's provenance, so the audio attaches to the capture the
  operator is already confirming — one flow, one send.
- **The segment defaults to the hovered subtitle cue**, which the adapter
  already knows, and is **easily adjustable** before a take: drag handles on a
  to-scale strip of the cue's neighbourhood, 0.1 s timecode fields, clicking an
  adjacent cue (or `add prev` / `add next`) to swallow it whole, and pad chips.
- **A pad is recorded on each side and is not selected.** Recording is
  real-time, so widening after a take is the expensive direction and trimming
  down is free. Recording the cue plus a pad, then defaulting the selection to
  the cue exactly, makes the common repair ("300 ms more at the end") one drag
  inside already-captured audio instead of a second take.
- **The player is restored.** Its position and paused/playing state are read
  before the seek and reasserted on every exit path — success, cancel, and
  failure alike.
- **The cost is stated before it is spent.** The record control reads the
  wall-clock length it will take; progress runs against a known length rather
  than a spinner.
- **A settings group** for the pad (before and after independently), a hard cap
  per take, the default selection after a take, the no-cue-known fallback, and
  whether to restore position.
- **Failure is confined to the panel.** Tab capture refuses for ordinary
  reasons (DRM, another extension holding the stream, no sound yet). The
  capture itself loses nothing and its primary action stays live.

## Capabilities

### New Capabilities

- `segment-recording`: capturing a bounded, automatically-driven span of a
  page's own audio — seeded from a subtitle cue, adjustable before the take,
  and attached to the capture being authored.

### Modified Capabilities

- `stabbur-capture`: the inline capture surface can carry audio recorded from
  the page, alongside the text and provenance it already carries.

## Non-goals

- **`yt-dlp` is not removed from stabbur or shadow.** This adds a browser-side
  path for the case where the operator is *on the page right now*; stabbur
  still needs server-side extraction for links the operator merely pastes.
  Keeping both is also what keeps this change clear of the in-flight root
  change `openspec/changes/ytdlp-client-unification`, which is rewriting that
  server-side path as this is designed.
- **No faster-than-real-time recording.** Considered and cut: tab capture
  records what the element plays, so a 2× take lands pitch-shifted, which is
  unusable for a pronunciation note and wrong for a listening one. Resampling
  it back was judged not worth the seconds saved.
- **No stabbur change.** A segment is an ordinary audio blob through the
  existing outbox.
- **The manual recording pill stays.** It is the free-running control and the
  documented fallback when automation refuses.

## Impact

- `extension/src/content/services/inlineCaptureSurfaceService.ts` — the panel
- a new content-script service driving seek → record → restore
- `extension/src/background/services/tabAudioRecorderService.ts` — a bounded,
  automatically-stopped take alongside the free-running one
- `extension/src/content/core/videoController.ts` — seek to an absolute time,
  and capture/restore of position and play state
- the subtitle adapters — exposing the hovered cue's end as well as its start,
  and its neighbours
- `popup/src/pages/SettingsPage` — the new settings group

## Provenance

Batch `refurbishing-fixes`, package *segment recording* (Quick Log item 13),
split out from *hover-translate & capture reliability* on 2026-12-20 because
it is a feature rather than a fix and should not hold up the four reliability
items. Designed with the operator against `mockups/segment-recording.html`.
