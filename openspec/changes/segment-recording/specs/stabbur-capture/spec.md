## MODIFIED Requirements

### Requirement: A video selection additionally carries its timecode
The system SHALL include the video identifier and the cue's start and end
timecodes when capturing a selection from video subtitles, and SHALL treat
that timecode purely as a record of where the text was found.

The recorded timecode SHALL remain that of the cue the text was found in,
even when the operator adjusts a recording span seeded from it — adjusting
what is recorded SHALL NOT rewrite the provenance.

#### Scenario: Capturing a subtitle selection
- **WHEN** the operator selects subtitle text during video playback and
  invokes capture
- **THEN** the capture carries the video identifier and the cue timecodes
  alongside the URL and title

#### Scenario: A timecode implies nothing about audio
- **WHEN** a capture carrying a video timecode is sent and the operator has
  not asked for audio
- **THEN** no audio is recorded, requested, or required, and the capture is
  complete without it

#### Scenario: Provenance survives an adjusted recording
- **WHEN** the operator widens or narrows a recording span seeded from a cue
  and sends the capture
- **THEN** the timecode carried by the capture is still the original cue's,
  not the adjusted span's

## ADDED Requirements

### Requirement: A capture can carry audio recorded from the page
The capture surface SHALL be able to carry audio recorded from the page
alongside the text and provenance it already carries, so that the text and
its audio are confirmed and sent as one capture rather than as two
independent deliveries the operator must later pair.

Audio obtained this way SHALL be delivered through the same queue as any
other audio the extension sends, so that an unreachable content service
delays delivery rather than losing it.

#### Scenario: Sending a capture with its audio
- **WHEN** the operator records audio on the capture surface and sends the
  capture
- **THEN** the note arrives with its text, its provenance, and that audio
  attached

#### Scenario: Only the selected audio is sent
- **WHEN** the recorded audio is longer than the operator's selection within
  it
- **THEN** only the selected portion is delivered

#### Scenario: The content service is unreachable
- **WHEN** a capture carrying audio cannot be delivered
- **THEN** it is queued and delivered later, exactly as any other capture is

#### Scenario: Audio remains optional
- **WHEN** the operator sends a capture without recording any audio
- **THEN** it is sent exactly as captures have always been sent
