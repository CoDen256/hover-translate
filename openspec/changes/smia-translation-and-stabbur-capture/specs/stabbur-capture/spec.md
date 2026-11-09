## ADDED Requirements

### Requirement: A note can be authored in the extension with no page involved
The system SHALL provide a surface for typing a word or phrase directly,
optionally translating it, and saving it to the content service as a draft
note whose origin asserts it was hand-authored.

#### Scenario: Creating a quick note
- **WHEN** the operator opens the extension with nothing selected, types a
  word, and saves
- **THEN** a draft note is created in the content service with a
  hand-authored origin and no page provenance

#### Scenario: Carrying a translation into the note
- **WHEN** the operator translates the typed word before saving
- **THEN** the obtained translations are included in the created note

#### Scenario: The required note fields are supplied
- **WHEN** a quick note is created without the operator choosing a note type
  or source language
- **THEN** defaults are supplied so the note is valid, and the operator can
  override either

### Requirement: Hand-authored and captured notes are separate gestures
The system SHALL keep authoring a note and capturing from a page as distinct
surfaces, and SHALL NOT offer page provenance as an option on the
hand-authoring surface.

#### Scenario: Authoring while a page is open
- **WHEN** the operator uses the hand-authoring surface while viewing a page
- **THEN** no page URL, title, or timecode is attached, and the note is
  recorded as hand-authored

#### Scenario: Capturing requires a selection
- **WHEN** the operator invokes capture with no text selected
- **THEN** no capture is sent

### Requirement: Selected page text is captured with its provenance
The system SHALL capture text selected anywhere on a page together with the
page URL, the page title, and the surrounding context, and SHALL send it to
the content service as a capture rather than as a hand-authored note.

#### Scenario: Capturing a selection on an arbitrary page
- **WHEN** the operator selects text on a page and invokes capture
- **THEN** a capture is sent carrying the selected text, the surrounding
  context, the page URL, and the page title

#### Scenario: Any obtained translations travel with the capture
- **WHEN** translations for the selected text have been obtained
- **THEN** they are included in the capture as the providers answered them

### Requirement: A video selection additionally carries its timecode
The system SHALL include the video identifier and the cue's start and end
timecodes when capturing a selection from video subtitles, and SHALL treat
that timecode purely as a record of where the text was found.

#### Scenario: Capturing a subtitle selection
- **WHEN** the operator selects subtitle text during video playback and
  invokes capture
- **THEN** the capture carries the video identifier and the cue timecodes
  alongside the URL and title

#### Scenario: A timecode implies nothing about audio
- **WHEN** a capture carrying a video timecode is sent
- **THEN** no audio is recorded, requested, or required, and the capture is
  complete without it

### Requirement: The page's audio can be recorded and captured
The system SHALL be able to record the audio playing in the current tab and
store it with the content service as content-addressed bytes, referenced by a
capture.

#### Scenario: Recording what was just heard
- **WHEN** the operator invokes audio capture after a passage has played
- **THEN** the recording includes audio from before the moment of invocation

#### Scenario: A recording becomes a capture
- **WHEN** a recording is kept
- **THEN** its bytes are stored with the content service and a capture
  referencing them is created

#### Scenario: The wide recording is preserved
- **WHEN** a recording is stored
- **THEN** the full recorded window is stored, with the interesting span
  recorded separately as a selection range rather than by trimming the bytes

### Requirement: A recording can be claimed by a note chosen later
The system SHALL allow a recording to be stored without deciding which note
it belongs to, and SHALL allow the operator to attach a stored, unclaimed
recording to an existing note afterwards.

#### Scenario: Recording before choosing a note
- **WHEN** audio is captured with no note selected
- **THEN** it is stored and appears among the recordings no note has claimed

#### Scenario: Attaching to an existing note
- **WHEN** the operator picks an unclaimed recording and an existing note
- **THEN** that note is updated to reference the recording's stored bytes

#### Scenario: The handoff does not require the editor to be open
- **WHEN** the operator attaches a recording while no content-service editor
  is open anywhere
- **THEN** the attachment succeeds

#### Scenario: Neither system addresses the other
- **WHEN** a recording is handed off between the extension and the content
  service's editor
- **THEN** the handoff happens entirely through the content service's own
  stored data, with no message passing between the extension and the editor
  and no awareness by either of the other's presence

### Requirement: A capture that cannot be sent is queued, never dropped
The system SHALL queue any capture or note that cannot be delivered, retry it
later, and preserve it across browser restarts until it is delivered.

#### Scenario: Capturing while the service is unreachable
- **WHEN** the operator captures text and the content service cannot be
  reached
- **THEN** the capture is queued and the operator is told it is pending,
  rather than losing it

#### Scenario: A queued capture survives a restart
- **WHEN** the browser is restarted with captures still queued
- **THEN** those captures are still queued afterwards

#### Scenario: A queued recording
- **WHEN** an audio capture is queued
- **THEN** its recorded bytes are preserved until delivery, not only its
  metadata

### Requirement: Delivering a queued capture twice creates one note
The system SHALL assign each capture an identifier at capture time, SHALL
reuse that identifier on every delivery attempt, and SHALL rely on it so that
a retried delivery does not create a second note.

#### Scenario: The response to a successful send is lost
- **WHEN** a capture is delivered successfully but the response never reaches
  the extension, and the capture is retried
- **THEN** exactly one note exists for that capture

#### Scenario: The identifier is stable across restarts
- **WHEN** a queued capture is retried after a browser restart
- **THEN** it is sent with the same identifier it was assigned at capture time
