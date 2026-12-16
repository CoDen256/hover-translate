## MODIFIED Requirements

### Requirement: Translations come from the linguistics service
The system SHALL obtain results by calling the linguistics service, naming
exactly one provider per request, and SHALL NOT embed its own translation
provider implementations other than the transport-failure fallback below.

The service offers two distinct kinds of lookup and the system SHALL treat
them as distinct: a machine-translation lookup, which renders arbitrary
selected text and returns one unlabelled rendering per provider; and a
dictionary lookup, which returns dictionary entries grouped by part of speech
and gender, each carrying sense items. A request SHALL be addressed to the
kind it belongs to, with that kind's own field names, and SHALL NOT carry
fields the service refuses for that kind.

#### Scenario: Translating a hovered word
- **WHEN** the operator hovers a word and no cached result exists
- **THEN** the system requests a result from the linguistics service for each
  selected provider of each enabled kind, naming that provider explicitly in
  each request

#### Scenario: A provider returns several candidates
- **WHEN** the service answers with more than one candidate for a provider
- **THEN** every candidate is shown, rather than the first being treated as
  the answer

#### Scenario: A request carries the kind's own field names
- **WHEN** a lookup of either kind is requested
- **THEN** the request is accepted by the service rather than rejected for a
  malformed or unrecognised field

#### Scenario: A field the kind refuses
- **WHEN** a field exists that one kind accepts and the other refuses
- **THEN** it is sent only to the kind that accepts it

### Requirement: The operator chooses which providers answer and in what order
The system SHALL let the operator select any number of providers **per kind**
and arrange them in an explicit order per kind, and SHALL call every selected
provider of every enabled kind for every lookup.

The selectable providers SHALL be those the service reports as registered for
that kind, obtained from the service rather than from a list maintained in the
extension.

#### Scenario: Two providers selected
- **WHEN** the operator has selected two providers and hovers a word
- **THEN** both providers are requested, and their results are displayed in
  the operator's chosen order

#### Scenario: The order is display order, not a priority chain
- **WHEN** a provider earlier in the order returns a result
- **THEN** every later provider is still requested and still displayed, with
  the order affecting only presentation

#### Scenario: The service's offering changes
- **WHEN** the service stops registering a provider for a kind
- **THEN** that provider is no longer offered for selection, is shown as no
  longer available if it was selected, and is dropped rather than being
  requested and failing on every lookup

#### Scenario: A provider registered for both kinds
- **WHEN** the same provider name is registered for both kinds and selected in
  both
- **THEN** it is requested once per kind and its two results are distinct and
  separately identifiable, never collapsed into one

#### Scenario: The provider listing cannot be obtained
- **WHEN** the service cannot be reached to report its providers
- **THEN** the operator's existing selection is retained and used, rather than
  being emptied

## ADDED Requirements

### Requirement: Each kind of lookup can be turned off independently
The system SHALL let the operator enable or disable each lookup kind
separately, with its own target languages, and SHALL request nothing for a
disabled kind.

#### Scenario: Only machine translation enabled
- **WHEN** the dictionary lookup is disabled and a word is hovered
- **THEN** no dictionary request is made and no dictionary result is shown

#### Scenario: Only the dictionary enabled
- **WHEN** the machine-translation lookup is disabled and a word is hovered
- **THEN** no machine-translation request is made and no such result is shown

#### Scenario: Both disabled
- **WHEN** both kinds are disabled and a word is hovered
- **THEN** the operator is told nothing is configured, rather than being shown
  an empty surface that reads as a failure

#### Scenario: Target languages are per kind
- **WHEN** the two kinds have different target languages configured
- **THEN** each kind is requested for its own languages only
