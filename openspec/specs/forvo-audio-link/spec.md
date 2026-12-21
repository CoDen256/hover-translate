## Purpose

Defines a small operator-facing helper on the Forvo pronunciation site: when
the operator activates a pronunciation, its audio address is presented in an
anchored surface with explicit Copy and Send actions, so that obtaining a
pronunciation's direct audio address does not require inspecting the
browser's network traffic by hand.

## Requirements

### Requirement: A pronunciation's audio address is obtainable by clicking it
The system SHALL present a pronunciation recording's audio address when the
operator activates that recording on the pronunciation site, so that
obtaining it does not require inspecting the browser's network traffic by
hand. The address SHALL be placed on the clipboard in response to an explicit
operator action on that presentation, never as an unrequested side effect of
playback — a clipboard write that the browser will not honour is not an
acceptable implementation.

#### Scenario: Activating a pronunciation
- **WHEN** the operator clicks a pronunciation on the site
- **THEN** that recording's audio address is presented to the operator
  alongside the recording it belongs to

#### Scenario: Copying the address
- **WHEN** the operator invokes the copy action on the presented address
- **THEN** the complete address is placed on the clipboard, not an
  abbreviated or visually truncated form of it

#### Scenario: Several recordings of one word
- **WHEN** a word has several recordings and the operator activates one
- **THEN** the address presented is that recording's, not another's, and the
  presentation is positioned so that which recording it refers to is
  unambiguous

#### Scenario: A second recording is activated
- **WHEN** the operator activates another recording while an address is
  already presented
- **THEN** the existing presentation is reused for the new recording rather
  than a second one appearing, and any transfer in progress for the previous
  recording is abandoned

#### Scenario: The recording still plays
- **WHEN** the operator activates a pronunciation
- **THEN** it plays as it always did, and the page's own behaviour is
  otherwise unchanged

### Requirement: The copy is confirmed without altering the page
The system SHALL confirm the outcome of the operator's actions within its own
presentation, without injecting controls into the page's own markup, moving
its content, or shifting any row's position. The presentation SHALL persist
until the operator dismisses it, and SHALL NOT disappear on a timer while an
address the operator has not yet copied is on display.

#### Scenario: Confirmation appears
- **WHEN** an address is copied
- **THEN** the outcome is confirmed within the presentation, and the
  presentation does not change size or move any control as a result

#### Scenario: Dismissal is the operator's
- **WHEN** an address is presented
- **THEN** it remains until the operator dismisses it, the page is scrolled
  away from the recording, or another recording is activated

#### Scenario: The page's layout
- **WHEN** the operator views the pronunciation listing
- **THEN** no control has been injected into it and no row has shifted
  position

#### Scenario: The address cannot be determined
- **WHEN** a recording's audio address cannot be determined from the page
- **THEN** the operator is told so within the presentation, no action that
  would require an address is offered, and nothing incorrect is placed on the
  clipboard

### Requirement: A presented recording can be stored by the content service
The system SHALL offer, alongside the copy action, an action that transfers
the recording's audio to the content service and reports the identifier the
service assigns it. The stored audio is unattached: it belongs to no note,
and the system SHALL say so rather than implying a note was created.

A failed transfer SHALL NOT be queued for later delivery — the audio remains
retrievable from its stable remote address, and the copy action remains the
complete recovery.

#### Scenario: Transferring a recording
- **WHEN** the operator invokes the transfer action on a presented recording
- **THEN** its audio is stored by the content service, and the identifier the
  service returns is presented to the operator in a form they can copy on its
  own

#### Scenario: Transferring the same recording twice
- **WHEN** the operator transfers a recording that was already transferred
- **THEN** the service returns the same identifier, and no duplicate is
  created

#### Scenario: The transfer fails
- **WHEN** either obtaining the audio or storing it fails
- **THEN** the system states that the transfer failed and which part of it
  failed, nothing is stored and nothing is queued, and the address and its
  copy action remain available
