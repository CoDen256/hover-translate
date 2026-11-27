## Why

hover-translate's hover-to-translate surface only works on sites with a
registered `ISiteAdapter`. tv.nrk.no (NRK TV) is a requested site with no
adapter yet, so subtitle hover does nothing there today. Live inspection of
a playing episode confirms the site's subtitle DOM fits the existing
adapter contract cleanly, but with one wrinkle not present in any of the
three existing adapters: the player's always-present controls overlay
(`tv-player-controls`) physically overlaps the caption zone and wins every
`elementFromPoint` hit test, so this adapter needs delegated hover (already
built, used by Netflix) rather than direct per-span listeners.

## What Changes

- Add `NrkTvSiteAdapter` implementing `ISiteAdapter` for `tv.nrk.no`.
- Register it in `content.ts` alongside the Netflix/YouTube/Cineby adapters.
- Use `usePointerDelegation: true` — confirmed required, not just a safe
  default. Live testing showed the caption span is entirely absent from
  `elementsFromPoint`'s hit-test stack while `pointer-events` is inherited
  `none`, and even after overriding it to `auto`, `elementFromPoint`
  (singular) always resolves to the overlapping controls layer, never the
  caption. Only a stack-scanning delegated handler (which NRK's DOM makes
  reachable at stack position ~8) can see the span at all.
- Add a `styles` override forcing `pointer-events: auto` on both the caption
  window (`tv-player-subtitles > div`) and the segment
  (`.tv-player-subtitle-text`) — confirmed required for the same reason:
  without it, the segment is unreachable even via the stack scan.
- Parse the per-episode id from the live-confirmed `tv-player[src]` attribute
  shape (`nrk:program:<id>`) for `getVideoId()`.

## Capabilities

### New Capabilities
- `site-adapters`: the extensibility contract (`ISiteAdapter` +
  `SiteAdapterRegistry`) that lets hover-translate attach to a host page's
  subtitle DOM without touching shared code, and the concrete site support
  this provides today (Netflix, YouTube, Cineby, NRK TV).

### Modified Capabilities
_None._ No existing spec currently documents per-site adapter behavior, so
there is nothing to modify — `site-adapters` is net-new.

## Impact

- `extension/src/common/adapters/`: new `NrkTvSiteAdapter.ts`.
- `extension/src/content/content.ts`: one new `SiteAdapterRegistry.register(...)` call.
- No changes to `MutationObserverService`, `DelegatedHoverHandler`,
  `subtitleCore`, or any other shared module — the existing
  `usePointerDelegation` / stack-scanning path already covers this case.
- No backend, schema, or cross-project impact; this is entirely scoped to
  the `hover-translate` submodule per D154.
