# segment-recording Specification

## Purpose
Recording a short, bounded span of a page's own audio — seeded from the subtitle
cue being captured and adjustable before the take — so it can be sent with that
capture.
## Requirements
### Requirement: A bounded span of the page's audio can be recorded automatically
The system SHALL be able to record a bounded span of the audio a page is
playing, driving the page's own player to do so: seeking to the span's start,
playing through it, and stopping at its end without the operator stopping it.

The span SHALL be seeded from the subtitle cue the capture was made from,
where one is known.

#### Scenario: Recording the cue that was captured
- **WHEN** the operator captures from a subtitle cue and invokes the segment
  recording action
- **THEN** the player seeks to the start of the span, plays through it, and
  the recording stops on its own at the span's end

#### Scenario: No cue is known
- **WHEN** the capture was made where no subtitle cue is known
- **THEN** the system follows its configured fallback, and by default does not
  offer segment recording at all rather than guessing a span

#### Scenario: The span exceeds the configured limit
- **WHEN** the span is longer than the configured maximum for one take
- **THEN** the system refuses to begin the recording and says so, rather than
  committing the operator to the wait

### Requirement: The span is adjustable before the recording is made
The system SHALL allow the operator to change the span before any recording
occurs, by direct manipulation, by numeric entry, and by extending over a
whole adjacent subtitle cue. Every presentation of the span SHALL reflect one
underlying value, so that no two readouts can disagree.

#### Scenario: Adjusting by direct manipulation
- **WHEN** the operator drags the span's start or end
- **THEN** the span, its stated cost, and any marking of it on the page's own
  player all change together

#### Scenario: Adjusting numerically
- **WHEN** the operator enters or steps a start or end value
- **THEN** the span changes by exactly that amount

#### Scenario: Extending over an adjacent cue
- **WHEN** the operator extends the span over a neighbouring subtitle cue
- **THEN** the span grows to include that whole cue

#### Scenario: Returning to the captured cue
- **WHEN** the operator resets the span
- **THEN** it returns exactly to the boundaries of the cue the capture was
  made from

### Requirement: The cost of a recording is stated before it is incurred
Because the recording occupies real time, the system SHALL state the
wall-clock duration a take will cost before the operator commits to it, and
SHALL report progress during the take against that known duration rather than
as an indeterminate wait.

#### Scenario: Before the take
- **WHEN** the operator is offered the recording action
- **THEN** the wall-clock duration it will take is stated, and it equals the
  span's length

#### Scenario: During the take
- **WHEN** a recording is running
- **THEN** the operator can see how much of the known duration remains

### Requirement: A margin is recorded beyond the span and is not selected
The system SHALL record a configurable margin on each side of the span, and
SHALL NOT include that margin in what is sent by default. The operator SHALL
be able to extend the selection into the already-recorded margin without
causing a second recording.

#### Scenario: The default selection after a take
- **WHEN** a recording completes
- **THEN** the selection is the span the operator chose, not the span plus its
  margin

#### Scenario: Widening into the margin
- **WHEN** the operator extends the selection outward into the recorded margin
- **THEN** the selection grows and no new recording is made

#### Scenario: The limit of the margin
- **WHEN** the operator extends the selection to the end of the recorded audio
- **THEN** it stops there, and audio that was never recorded cannot be
  selected

#### Scenario: The recorded span's own boundaries stay visible
- **WHEN** the operator views the recorded audio
- **THEN** the boundaries of the span that was asked for are distinguishable
  from the selection controls, and are not themselves movable

### Requirement: The player is left as it was found
The system SHALL read the player's position and whether it was playing before
it seeks, and SHALL restore both on every exit from a take — whether the take
succeeded, was cancelled, or failed.

#### Scenario: After a successful take
- **WHEN** a recording completes
- **THEN** the player is returned to the position and play state it had before
  the recording began

#### Scenario: After a cancelled take
- **WHEN** the operator cancels a running recording
- **THEN** the partial recording is discarded and the player is restored

#### Scenario: After a failed take
- **WHEN** a recording cannot be made
- **THEN** the player is restored, and the system states that it has been

#### Scenario: Cancelling does not save
- **WHEN** the operator cancels a running recording
- **THEN** nothing is kept — a partial span is never offered as a result

### Requirement: A refused recording costs nothing but the audio
When the browser will not provide the page's audio, the system SHALL confine
the failure to the recording, naming a reason, and SHALL leave the capture
being authored fully intact and sendable without audio.

#### Scenario: Tab audio is unavailable
- **WHEN** the browser refuses to provide the tab's audio
- **THEN** the system states that it was refused and why, and the capture's
  own send action remains available

#### Scenario: Sending without audio
- **WHEN** the operator sends a capture after a failed recording
- **THEN** it is sent exactly as a capture with no audio has always been sent

