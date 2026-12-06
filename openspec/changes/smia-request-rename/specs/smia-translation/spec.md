## MODIFIED Requirements

### Requirement: The source language is configured, not detected
The system SHALL require the source language to be a configured value and
SHALL send it explicitly on every request, as the request's `lang_from`
field. The target language SHALL be sent as `lang_to`, and the text to
translate as `query` — the linguistics service's shared request vocabulary.
The former field names `text`, `from` and `to` SHALL NOT be sent.

#### Scenario: Requesting a translation
- **WHEN** any translation request is issued
- **THEN** its body carries `query`, `lang_from`, `lang_to` and `provider`, and none of `text`, `from` or `to`
- **AND** `lang_from` names the configured source language, with no reliance on automatic detection
