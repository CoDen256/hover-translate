## Purpose

Defines how the extension obtains and renders translations from the
linguistics service's multi-provider `/translations` endpoint, as a
provider × target-language matrix the operator configures and compares,
with a local transport-failure fallback and no prefetching.

## Requirements

### Requirement: Translations come from the linguistics service
The system SHALL obtain translations by calling the linguistics service's
translation endpoint, naming exactly one provider per request, and SHALL NOT
embed its own translation provider implementations other than the
transport-failure fallback below.

#### Scenario: Translating a hovered word
- **WHEN** the operator hovers a word and no cached result exists
- **THEN** the system requests a translation from the linguistics service for
  each selected provider, naming that provider explicitly in each request

#### Scenario: A provider returns several candidates
- **WHEN** the service answers with more than one candidate for a provider
- **THEN** every candidate is shown, rather than the first being treated as
  the answer

### Requirement: The operator chooses which providers answer and in what order
The system SHALL let the operator select any number of translation providers
and arrange them in an explicit order, and SHALL call every selected provider
for every translation.

#### Scenario: Two providers selected
- **WHEN** the operator has selected two providers and hovers a word
- **THEN** both providers are requested, and their results are displayed in
  the operator's chosen order

#### Scenario: The order is display order, not a priority chain
- **WHEN** a provider earlier in the order returns a result
- **THEN** every later provider is still requested and still displayed, with
  the order affecting only presentation

### Requirement: The operator chooses target languages and their order
The system SHALL let the operator select any number of target languages and
arrange them in an explicit order, and SHALL request every selected provider
for every selected target language.

#### Scenario: Two providers and two languages
- **WHEN** two providers and two target languages are selected and a word is
  hovered
- **THEN** all four provider-language combinations are requested and
  displayed, arranged in the operator's chosen orders

### Requirement: Each result renders as it arrives
The system SHALL display each provider-language result independently as soon
as that request resolves, SHALL show a pending indicator for results not yet
returned, and SHALL NOT wait for all requests to complete before displaying
any. This holds in every surface that displays translations, not only the
hover tooltip.

#### Scenario: One provider is slower than another
- **WHEN** one selected provider responds markedly later than another
- **THEN** the faster result is visible while the slower one is still
  pending, rather than both appearing together

#### Scenario: One provider fails while others succeed
- **WHEN** one provider-language request fails
- **THEN** that result reports its failure in place and every other result is
  still displayed

#### Scenario: Results arriving in a note-authoring surface
- **WHEN** translations are requested by a note-authoring or capture surface
- **THEN** each resolves into that surface independently, with the same
  pending and failure reporting as the hover tooltip

### Requirement: Pending translations are abandoned when no longer wanted
The system SHALL abort every in-flight translation request for a target once
that target is no longer wanted — because the pointer has left a hovered
word, or because the surface that requested them has been dismissed.

#### Scenario: The pointer leaves before results arrive
- **WHEN** the pointer leaves a hovered word while its requests are in flight
- **THEN** those requests are aborted and no tooltip is rendered from them

#### Scenario: Moving across many words quickly
- **WHEN** the pointer passes across many words in rapid succession
- **THEN** only the currently hovered word has requests in flight

#### Scenario: A note-authoring surface is dismissed mid-flight
- **WHEN** the operator dismisses a capture or note-authoring surface while
  its translation requests are in flight
- **THEN** those requests are aborted

### Requirement: A local translator answers only when the service is unreachable
The system SHALL fall back to a bundled local translator only when a request
to the linguistics service fails at the transport level, SHALL NOT fall back
when the service answers successfully with no candidates, and SHALL mark any
result produced by the fallback as coming from it.

#### Scenario: The service is unreachable
- **WHEN** a translation request fails because the service cannot be reached
- **THEN** the local translator supplies a translation, and the displayed
  result identifies it as the fallback

#### Scenario: A provider genuinely has no entry
- **WHEN** the service responds successfully with zero candidates for a
  provider
- **THEN** that result is displayed as empty, and the fallback is not invoked
  in its place

#### Scenario: The fallback's result has the same shape
- **WHEN** the fallback supplies a translation
- **THEN** it is presented as a single candidate, with no additional fields
  that a service-supplied result would not have

### Requirement: Translations are not fetched before they are asked for
The system SHALL request a translation only in response to the operator
targeting the text — by hovering it, or by opening a note-authoring or
capture surface that carries it — and SHALL NOT issue translation requests in
response to page or subtitle content merely appearing.

#### Scenario: New subtitles appear
- **WHEN** a new subtitle cue is rendered and the operator hovers nothing
- **THEN** no translation request is issued

#### Scenario: A capture surface opens carrying text
- **WHEN** the operator opens a capture surface prefilled with selected text
- **THEN** translations for that text are requested, because opening the
  surface is the operator targeting it

#### Scenario: A capture surface opens carrying no text
- **WHEN** the operator opens a capture surface with nothing selected
- **THEN** no translation request is issued until there is text to translate

#### Scenario: Text is typed into a surface that opened empty
- **WHEN** the operator types text into a note-authoring or capture surface
  that opened with none, and pauses
- **THEN** translations for what was typed are requested

### Requirement: An explicit control re-requests translations on demand
The system SHALL offer, on the note-authoring and capture surfaces, a control
that requests translations for the current text immediately, and SHALL keep
that control available whenever those surfaces are open.

#### Scenario: Re-running after an edit
- **WHEN** the operator edits the text and activates the translate control
  without waiting
- **THEN** translations for the edited text are requested immediately

#### Scenario: The control is present with no text
- **WHEN** a note-authoring surface is open with its text field empty
- **THEN** the translate control is visible, and no request has been issued on
  its own

### Requirement: Results are cached locally per provider and language
The system SHALL cache translation results locally, keyed such that the same
text requested for a different provider or a different target language is a
distinct entry, and SHALL serve a cached result without a network request.

#### Scenario: Re-hovering a word
- **WHEN** a word previously translated with the same provider and target
  language is hovered again
- **THEN** the cached result is displayed with no network request

#### Scenario: The same word for a different language
- **WHEN** a cached word is requested for a target language not previously
  requested
- **THEN** a new request is made rather than the cached entry being reused

### Requirement: The source language is configured, not detected
The system SHALL require the source language to be a configured value and
SHALL send it explicitly on every request.

#### Scenario: Requesting a translation
- **WHEN** any translation request is issued
- **THEN** it names the configured source language, with no reliance on
  automatic detection

### Requirement: Language codes are translated between services at one place
The system SHALL convert between the linguistics service's language codes and
the content service's language codes in a single component.

#### Scenario: Requesting a translation for display
- **WHEN** a translation is requested for a target language the operator
  configured
- **THEN** the linguistics service's code for that language is used, derived
  in that one component

#### Scenario: Sending a note or capture onward
- **WHEN** a note or capture is sent to the content service
- **THEN** its source language uses the content service's code, derived in
  that same component
