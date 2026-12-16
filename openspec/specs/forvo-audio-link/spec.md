## Purpose

Defines a small operator-facing helper on the Forvo pronunciation site: when
the operator activates a pronunciation, its audio address is placed on the
clipboard, so that obtaining a pronunciation's direct audio address does not
require inspecting the browser's network traffic by hand.

## Requirements

### Requirement: A pronunciation's audio address is obtainable by clicking it
The system SHALL place a pronunciation recording's audio address on the
clipboard when the operator activates that recording on the pronunciation
site, so that obtaining it does not require inspecting the browser's network
traffic by hand.

#### Scenario: Activating a pronunciation
- **WHEN** the operator clicks a pronunciation on the site
- **THEN** that recording's audio address is placed on the clipboard

#### Scenario: Several recordings of one word
- **WHEN** a word has several recordings and the operator activates one
- **THEN** the address placed on the clipboard is that recording's, not
  another's

#### Scenario: The recording still plays
- **WHEN** the operator activates a pronunciation
- **THEN** it plays as it always did, and the page's own behaviour is
  otherwise unchanged

### Requirement: The copy is confirmed without altering the page
The system SHALL confirm that the address was copied, in a way that does not
add controls to the page, move its content, or persist after the confirmation
is no longer useful.

#### Scenario: Confirmation appears and leaves
- **WHEN** an address is copied
- **THEN** a brief confirmation is shown and then disappears on its own

#### Scenario: The page's layout
- **WHEN** the operator views the pronunciation listing
- **THEN** no control has been injected into it and no row has shifted
  position

#### Scenario: The address cannot be determined
- **WHEN** a recording's audio address cannot be determined from the page
- **THEN** the operator is told so, and nothing incorrect is placed on the
  clipboard
