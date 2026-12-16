## Purpose

Defines the hover tooltip's visual presentation: a self-contained surface
whose size, typeface and colour are independent of the host page, whose
appearance is configurable only by size, and whose provider × target-language
results are presented as bands and reused wherever translations are shown.
## Requirements
### Requirement: The tooltip's size is independent of the page it floats over
The system SHALL size every element of the translation tooltip from its own
scale in absolute units, and SHALL NOT derive any size from the host page, the
video player's caption settings, or any computed style of the hovered element.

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
  size, and every size derives from the operator's configured scale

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

### Requirement: Each surface's text size is chosen from a continuous range
The system SHALL let the operator choose each surface's text size as a value
within a defined range rather than from a fixed set of named steps, and SHALL
render the surface at the chosen value.

#### Scenario: Choosing an intermediate size
- **WHEN** the operator chooses a text size between two values they could
  previously have chosen
- **THEN** the surface renders at that size, rather than snapping to a nearer
  preset

#### Scenario: The range's ends
- **WHEN** the operator chooses the smallest or the largest size the control
  permits
- **THEN** the surface renders completely and legibly at that size, with no
  element clipped, overlapping, or reduced below legibility

#### Scenario: The default size
- **WHEN** the operator has never changed the text size
- **THEN** each surface renders at its default, and that default is the size
  the surface rendered at before this control existed

### Requirement: Each surface's width is configured independently of its text size
The system SHALL let the operator set each surface's width as its own value
within a defined range, and SHALL NOT derive the width from the text size.

#### Scenario: Widening without changing the text
- **WHEN** the operator increases a surface's width and leaves its text size
  alone
- **THEN** that surface becomes wider and its text stays the same size

#### Scenario: Enlarging the text without changing the width
- **WHEN** the operator increases a surface's text size and leaves its width
  alone
- **THEN** the text becomes larger within the same width, wrapping as needed

#### Scenario: The width is the surface's limit, not its minimum
- **WHEN** a surface's content is narrower than the configured width
- **THEN** the surface is only as wide as its content needs, up to that limit

### Requirement: A surface's internal metrics scale with its text
The system SHALL scale a surface's internal spacing and the widths of its
internal columns together with its text size, so that enlarging the text
enlarges the surface's layout rather than only its glyphs.

#### Scenario: Enlarging the text
- **WHEN** the operator increases a surface's text size
- **THEN** that surface's internal padding, gaps, and the columns naming its
  languages and providers grow with the text, keeping their visual
  relationship to it

#### Scenario: The default renders as before
- **WHEN** both surfaces are at their default text size and width
- **THEN** they render as they did before these controls existed

### Requirement: The appearance settings show what they will do before they are applied
The system SHALL show, alongside the size and width controls, a live
representation of each surface that re-renders as its controls change.

#### Scenario: Moving a control
- **WHEN** the operator changes a size or width control
- **THEN** the corresponding surface's representation updates to show that
  value, without the operator opening the real surface

#### Scenario: A combination that wraps badly
- **WHEN** the operator chooses a large text size together with a narrow width
- **THEN** the representation shows the resulting wrapping, so the combination
  is visible before it is in use

#### Scenario: Restoring the defaults
- **WHEN** the operator restores the defaults
- **THEN** every one of the four values returns to its default and the
  representations update to match

### Requirement: The configured sizing applies wherever translations are shown
The system SHALL apply the note-surface sizing to the translations
presentation whenever it appears inside a note-authoring or capture surface,
and the tooltip sizing whenever it appears as the hover tooltip.

#### Scenario: The block inside a note surface
- **WHEN** the operator changes the note-surface text size and opens a
  note-authoring or capture surface
- **THEN** the translations presentation inside it renders at that size

#### Scenario: The block as the tooltip
- **WHEN** the operator changes the tooltip text size and hovers a word
- **THEN** the tooltip renders at that size, and the note surfaces are
  unaffected

#### Scenario: Every surface that shows translations
- **WHEN** the note-surface sizing is changed
- **THEN** every note-authoring and capture surface that shows translations
  reflects it, with none left at a fixed size the setting cannot reach

### Requirement: The tooltip does not repeat the text being translated
The system SHALL NOT display the hovered text within the tooltip, and SHALL
begin the tooltip at its translation content.

#### Scenario: Hovering a word
- **WHEN** the operator hovers a word
- **THEN** the tooltip shows the translations without restating the hovered
  word above them

#### Scenario: The service is unreachable
- **WHEN** the local fallback answers because the service could not be reached
- **THEN** the tooltip still reports that the fallback produced the result,
  with that indication remaining visible despite the removal of the row that
  previously carried it

### Requirement: The tooltip's appearance is not operator-configurable beyond its size and width
The system SHALL offer exactly four tooltip and note-surface appearance
settings — a text size and a width for the hover tooltip, and a text size and
a width for the note surfaces — and SHALL NOT offer settings for either
surface's typeface, text colour, background colour, background opacity, text
opacity, or text edge style, nor any option to adopt the player's caption
settings.

#### Scenario: Opening the appearance settings
- **WHEN** the operator opens the appearance settings
- **THEN** a text size and a width control are present for the tooltip and for
  the note surfaces, and no typeface, colour, opacity, edge style or
  caption-adopting control is present

#### Scenario: Changing a text size
- **WHEN** the operator changes a surface's text size and views that surface
- **THEN** the whole surface scales together on its single scale, with the
  relationship between its parts unchanged

#### Scenario: The two surface groups are independent
- **WHEN** the operator changes the tooltip's text size
- **THEN** the note surfaces' text size is unaffected, and vice versa

#### Scenario: A stored appearance from an earlier version
- **WHEN** the extension loads an appearance setting stored by a version that
  offered named size steps, or by a version that had the caption-mirroring
  fields
- **THEN** it renders correctly at a defined size rather than failing or
  applying a stored typeface or colour

