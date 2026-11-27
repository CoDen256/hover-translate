## ADDED Requirements

### Requirement: Site support is additive via ISiteAdapter
The extension SHALL support hover-translate on a host page only through a
registered `ISiteAdapter` implementation, selected by
`SiteAdapterRegistry.getActiveAdapter()`. Adding support for a new site
SHALL NOT require changes to shared hover, mutation-observer, or tooltip
code.

#### Scenario: No adapter matches the current page
- **WHEN** no registered adapter's `isMatch()` returns true for the current
  hostname
- **THEN** `SiteAdapterRegistry.getActiveAdapter()` returns `null` and no
  hover-translate behavior is attached to the page

### Requirement: NRK TV subtitle hover support
The extension SHALL support subtitle hover-translate on `tv.nrk.no` via an
`ISiteAdapter` that targets the player's light-DOM subtitle elements
(`tv-player-subtitles > div > span.tv-player-subtitle-text`) and resolves
the current episode id from the `tv-player` element's `src` attribute
(`nrk:program:<id>`).

#### Scenario: Hovering a subtitle word during playback
- **WHEN** a user hovers a word inside the current caption on an active
  `tv.nrk.no` episode page
- **THEN** the hover-translate tooltip appears for that word, despite the
  player's always-visible controls overlay (scrubber, index points, nav
  bar) occupying the same screen region as the caption

#### Scenario: Navigating away from tv.nrk.no
- **WHEN** the active page is not `tv.nrk.no`
- **THEN** the NRK TV adapter's `isMatch()` returns false and it is not
  selected as the active adapter

#### Scenario: Resolving the episode id for capture provenance
- **WHEN** the NRK TV adapter is active on an episode page
- **THEN** `getVideoId()` returns the id captured from the `tv-player`
  element's `src` attribute (the portion after `nrk:program:`), or `null`
  if no `tv-player` element with that attribute shape is present
