## ADDED Requirements

### Requirement: A result states which kind of lookup produced it
The system SHALL mark each result row with the kind of lookup that produced
it, so that a machine rendering and a dictionary entry are distinguishable
without the operator knowing which providers belong to which kind.

The mark SHALL be a small colour-coded indicator adjacent to the provider
name. It SHALL NOT introduce a heading, a section, a legend, or any
restructuring of the band-and-chip presentation, and SHALL NOT change the
surface's sizing, spacing or colours.

#### Scenario: Both kinds answer for one language
- **WHEN** a language band carries both a machine rendering and a dictionary
  entry
- **THEN** each row carries its own kind indicator and the two are
  distinguishable from each other

#### Scenario: One kind disabled
- **WHEN** only one kind is enabled
- **THEN** the surface is presented as it was before kinds existed, with no
  section, heading or legend introduced by the indicator

#### Scenario: The indicator carries no text
- **WHEN** a result row is displayed
- **THEN** the kind is conveyed without adding a label, abbreviation or legend
  that competes with the provider name

### Requirement: A dictionary result carries its part of speech and gender
The system SHALL show a dictionary result's part of speech and gender in the
candidate's existing gloss line, subordinate to the term, using the gloss
presentation the surface already defines.

#### Scenario: A dictionary candidate with a part of speech
- **WHEN** a dictionary result names a part of speech and a gender
- **THEN** both appear in that candidate's own gloss line, visually
  subordinate to the term

#### Scenario: A machine rendering
- **WHEN** a machine-translation result is displayed
- **THEN** no part of speech or gender is shown for it, and no placeholder
  stands in for one

#### Scenario: A dictionary result without a part of speech
- **WHEN** a dictionary result names no part of speech
- **THEN** the gloss line omits it rather than showing an empty marker
