## MODIFIED Requirements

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

## ADDED Requirements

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

## REMOVED Requirements

### Requirement: The tooltip's appearance is not operator-configurable beyond its size
**Reason**: Renamed and widened, not deleted. The requirement now governs a
width control as well as a text size, for each of the two surface groups, so
its header no longer described it — it is re-added above as *"The tooltip's
appearance is not operator-configurable beyond its size **and width**"*. The
substance it protected is unchanged and strengthened: the caption-mirroring
typeface, colour, opacity and edge-style controls stay deleted, and the new
controls are the only appearance settings that exist.
**Migration**: None. A stored named size (`small`/`medium`/`large`) migrates
onto 11/13/16px; the pre-`capture-and-tooltip-ux` eight-field theme still
resolves to defaults.
