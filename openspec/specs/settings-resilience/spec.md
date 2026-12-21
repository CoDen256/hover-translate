## Purpose

Defines how the extension keeps its stored settings usable across versions:
any stored settings shape resolves to a renderable shape at every read, and no
surface renders blank because of a render failure.

## Requirements

### Requirement: Any stored settings shape resolves to a renderable shape

The extension SHALL normalise the stored settings object against its defaults
at **every** point where it is read, rather than relying on a one-time
migration having run. Normalisation SHALL be total: a missing value, a
partial object, an object written by an older or newer version of the
extension, and a null or absent value SHALL each resolve to a complete
settings object that every consumer can dereference.

A stored object that is already current SHALL resolve to itself, unchanged.

#### Scenario: Settings stored in a superseded shape

- **WHEN** the stored settings object is in a shape predating the current one
  and no migration has run
- **THEN** every surface that reads settings renders normally, using defaults
  for the values the stored object does not carry

#### Scenario: Settings absent entirely

- **WHEN** no settings object is stored, or the stored value is null
- **THEN** reads resolve to the defaults and no surface fails to render

#### Scenario: Settings partially present

- **WHEN** the stored object carries some of a group's fields but not others
- **THEN** the absent fields resolve to their defaults and the present fields
  are preserved

#### Scenario: A write from another version arrives at runtime

- **WHEN** the stored settings change while the extension is running and the
  new value is not in the current shape
- **THEN** the change is normalised before it is adopted, exactly as an
  initial read would be

### Requirement: No surface renders blank because of a render failure

The extension's popup SHALL contain an error boundary such that a render
failure in any page presents a legible message identifying that something
failed, rather than an empty surface.

#### Scenario: A page throws while rendering

- **WHEN** a popup page raises an exception during render
- **THEN** the popup shows an error message in place of that page, and does
  not present a blank white area
