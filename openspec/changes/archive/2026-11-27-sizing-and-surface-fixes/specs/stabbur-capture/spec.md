## ADDED Requirements

### Requirement: The capture surface can be dismissed with a visible control
The system SHALL provide a visible control on the capture surface that
dismisses it without sending, in addition to the keyboard dismissal.

#### Scenario: Dismissing with the control
- **WHEN** the operator activates the capture surface's dismiss control
- **THEN** the surface closes, nothing is sent, and nothing is queued

#### Scenario: The control is discoverable
- **WHEN** the capture surface is open
- **THEN** the dismiss control is visible without the operator hovering,
  scrolling, or expanding anything

#### Scenario: Keyboard dismissal still works
- **WHEN** the operator presses Escape
- **THEN** the surface closes exactly as the control would have closed it

### Requirement: Clicking a hovered word opens the capture surface for it
The system SHALL, when the operator clicks a word the tooltip is translating,
open the capture surface prefilled with that word, its surrounding context and
the page's provenance — the same surface, prefilled the same way, as selecting
that word and invoking capture.

#### Scenario: Clicking a subtitle word
- **WHEN** the operator clicks a hovered subtitle word
- **THEN** the capture surface opens prefilled with that word, and nothing is
  sent until the operator confirms

#### Scenario: The provenance matches a selection's
- **WHEN** the operator clicks a word on a video page and confirms
- **THEN** the capture carries the same video identifier, cue timecode, url
  and title that capturing a selection of that word would have carried

#### Scenario: Clicking does not save to the local dictionary
- **WHEN** the operator clicks a hovered word
- **THEN** nothing is added to the local dictionary

#### Scenario: A modified click saves to the local dictionary
- **WHEN** the operator clicks a hovered word while holding the modifier key
- **THEN** the word and its translation are saved to the local dictionary and
  no capture surface opens

#### Scenario: No configuration chooses between them
- **WHEN** the operator opens the settings
- **THEN** no setting governs what a click does, both gestures being always
  available

### Requirement: Every note-authoring surface shows the same fields and the same translations
The system SHALL present the same note fields and the same translations
presentation on every surface from which a note can be authored — the
extension's hand-authoring surface, the in-page capture surface, and the
surface that sends a recording.

#### Scenario: Comparing the three surfaces
- **WHEN** the operator compares the hand-authoring surface, the capture
  surface and the recording-send surface
- **THEN** all three present the same note fields in the same visual design,
  and all three show translations in the same presentation

#### Scenario: Translations when sending a recording
- **WHEN** the operator opens the surface that sends a recording and its text
  field carries text
- **THEN** translations for that text are requested and displayed, as they are
  on the other two surfaces

#### Scenario: Translations are still never stored
- **WHEN** the operator sends a recording whose translations have resolved
- **THEN** the created note carries no translations
