## MODIFIED Requirements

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

<!-- The scenario "Sending a captured translation onward" is WITHDRAWN. It
required that a provider's own language code be preserved in the translations
carried by a capture; captures and notes no longer carry translations at all
(stabbur-capture, design D4), so there is no provider code left to preserve.
The requirement's remaining substance — one component owns the conversion — is
unchanged, and the `nb` / `no` reconciliation it governs is untouched. -->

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

## ADDED Requirements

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
