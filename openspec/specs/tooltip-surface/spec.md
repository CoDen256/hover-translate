## Purpose

Defines the hover tooltip's visual presentation: a self-contained surface
whose size, typeface and colour are independent of the host page, whose
appearance is configurable only by size, and whose provider × target-language
results are presented as bands and reused wherever translations are shown.

## Requirements

### Requirement: The tooltip's size is independent of the page it floats over
The system SHALL size every element of the translation tooltip from its own
fixed scale in absolute units, and SHALL NOT derive any size from the host
page, the video player's caption settings, or any computed style of the
hovered element.

#### Scenario: The player's caption size is changed
- **WHEN** the same word is hovered with the player's caption size set to 50%,
  then to 100%, then to 200%
- **THEN** the tooltip renders at an identical size all three times, and only
  the captions behind it change

#### Scenario: The same word on a different site
- **WHEN** the same word is hovered on two sites whose subtitle styling
  differs
- **THEN** the tooltip renders at an identical size on both

#### Scenario: No size is relative to an inherited one
- **WHEN** the tooltip's styles are inspected
- **THEN** no element's size is expressed as a fraction of an inherited font
  size

### Requirement: The tooltip does not inherit the page's typeface or colour
The system SHALL render the tooltip in its own typeface and its own colours on
its own surface, and SHALL NOT copy the font family, text colour, background,
opacity or text shadow of the subtitle or of any page element.

#### Scenario: Hovering over styled subtitles
- **WHEN** a word is hovered in subtitles rendered in a distinctive typeface
  and colour
- **THEN** the tooltip uses neither, and is visibly the extension's own
  surface rather than a caption

#### Scenario: Readability over a bright frame
- **WHEN** the tooltip is shown over a bright, low-contrast region of video
- **THEN** its text remains legible against its own ground

### Requirement: The tooltip's appearance is not operator-configurable beyond its size
The system SHALL offer exactly one tooltip appearance setting — its size —
and SHALL NOT offer settings for the tooltip's typeface, text colour,
background colour, background opacity, text opacity, or text edge style, nor
any option to adopt the player's caption settings.

#### Scenario: Opening the appearance settings
- **WHEN** the operator opens the tooltip's appearance settings
- **THEN** a size control is present and no typeface, colour, opacity, edge
  style or caption-adopting control is present

#### Scenario: Changing the size
- **WHEN** the operator changes the size setting and hovers a word
- **THEN** the whole tooltip scales together on its single scale, with the
  relationship between its parts unchanged

#### Scenario: A stored appearance from an earlier version
- **WHEN** the extension loads settings stored by a version that had the
  caption-mirroring appearance fields
- **THEN** it starts with the default size and renders correctly, rather than
  failing or applying a stored typeface or colour

### Requirement: Translations are presented as one band per target language
The system SHALL present the provider × target-language results as one band
per target language, stacked vertically, each band naming every configured
provider in a fixed gutter, with each candidate rendered as its own discrete
chip stacked vertically within its provider's row.

#### Scenario: Two providers and two target languages
- **WHEN** two providers and two target languages are configured and a word is
  hovered
- **THEN** two bands are shown, one per language, and within each band each
  provider is named once with its candidates below it

#### Scenario: Adding a third target language
- **WHEN** a third target language is configured and a word is hovered
- **THEN** a third band is added below the others and the tooltip does not
  become wider

#### Scenario: One provider and one target language
- **WHEN** exactly one provider and one target language are configured
- **THEN** a single band is shown that reads as a deliberate layout rather
  than a broken grid

#### Scenario: Uneven candidate counts
- **WHEN** one provider returns four candidates for a language and another
  returns one
- **THEN** each candidate is its own chip and no chip can be read as
  belonging to the wrong provider

#### Scenario: A provider's sense gloss
- **WHEN** a candidate carries a sense or part-of-speech gloss
- **THEN** that gloss is shown inside that candidate's own chip, visually
  subordinate to the term

### Requirement: Every result state is reported in place, never as a replacement
The system SHALL render each provider-language result's state within its own
position in the band layout, and SHALL NOT replace the whole presentation
with a single message when individual results are pending, empty, or failed.

#### Scenario: Results arriving at different times
- **WHEN** one result has resolved and another is still in flight
- **THEN** the resolved one is readable and the pending one shows a pending
  indicator in its own position

#### Scenario: One provider fails
- **WHEN** one provider-language request fails while others succeed
- **THEN** that position reports its failure and every other result remains
  displayed

#### Scenario: Empty and unconfigured results
- **WHEN** a result is empty because the provider has no entry, or absent
  because the provider is not configured for that language
- **THEN** each is reported distinguishably in its own position

#### Scenario: The service is unreachable
- **WHEN** every request fails at the transport level and the local fallback
  answers
- **THEN** the presentation shows the fallback's answer marked as the
  fallback, in place of the provider bands

### Requirement: The tooltip is not interactive
The system SHALL keep the tooltip free of interactive elements, SHALL NOT
make any part of it a hover, focus, scroll or click target, and SHALL ensure
every state is legible without interaction.

#### Scenario: The pointer passes over the tooltip
- **WHEN** the pointer moves across the tooltip
- **THEN** nothing within it responds, and the pointer's position is governed
  entirely by the page beneath it

#### Scenario: Content exceeding the available space
- **WHEN** the results are taller or wider than the space available
- **THEN** the content wraps or the surface grows, and no part of the tooltip
  becomes scrollable

### Requirement: The translations presentation is reused wherever translations are shown
The system SHALL render translations in the note-authoring surfaces using the
same presentation component as the hover tooltip, rather than a separate
implementation.

#### Scenario: Comparing the two surfaces
- **WHEN** the same word's translations are shown in the hover tooltip and in
  a note-authoring surface
- **THEN** the two presentations are visually identical in layout,
  typographic scale and state rendering

#### Scenario: The presentation on a light host surface
- **WHEN** the presentation is rendered inside a note-authoring surface on a
  light background
- **THEN** it remains legible and keeps the same scale and structure it has
  over video
