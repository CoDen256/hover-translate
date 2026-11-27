## 1. Adapter implementation

- [x] 1.1 Create `extension/src/common/adapters/NrkTvSiteAdapter.ts` implementing `ISiteAdapter`:
  - `name = "NRK TV"`
  - `isMatch()`: `/tv\.nrk\.no/.test(window.location.hostname)`
  - `captionContainerSelector = "tv-player-subtitles"`
  - `captionWindowSelector = "tv-player-subtitles > div"`
  - `captionSegmentSelector = ".tv-player-subtitle-text"`
  - `usePointerDelegation = true`
  - `getBoundingContainer()`: `document.querySelector("tv-player")`
  - `getVideoId()`: parse `tv-player[src]` (shape `nrk:program:<id>`) via `/nrk:program:(.+)/`, return the captured group or `null`
- [x] 1.2 Add the `styles` override forcing `pointer-events: auto` on `tv-player-subtitles > div` and `.tv-player-subtitle-text` (mirror `CinebySiteAdapter`'s pattern). *Corrected: needs `!important` (mirror `NetflixSiteAdapter`, not Cineby). NRK puts a `pointer-events-none` utility CLASS on the window div, which outranks a two-type-selector rule, so the window half was silently inert — see design C2.*

## 2. Registration

- [x] 2.1 In `extension/src/content/content.ts`, import `NrkTvSiteAdapter` and add `SiteAdapterRegistry.register(new NrkTvSiteAdapter());` alongside the existing YouTube/Cineby/Netflix registrations.

## 2b. Shared-splitter fix (added after live verification)

- [x] 2b.1 Replace `subtitleCore.splitCaptionIntoSpans`'s destroy-and-rebuild
      (`captionSegment.textContent = ""`) with in-place text-node replacement,
      preserving comment nodes. Required because NRK's `tv-player-subtitles`
      is a Lit component whose child-part markers live inside the caption
      span; wiping it broke the renderer permanently. See design C1.
- [x] 2b.2 Guard against re-entrancy: skip nodes already carrying
      `TOOLTIP_WORD_CLASS`, so in-place splitting cannot nest word spans.
      *Verified on YouTube: 0 nested word spans after repeated re-splits.*

## 3. Verification

- [x] 3.1 Build the extension and load it unpacked; open a `tv.nrk.no` episode with subtitles (e.g. a Folkeopplysningen episode) and confirm hovering a subtitle word shows the hover-translate tooltip while the video keeps playing/pausing as expected. *Verified 2026-11-27: hovering `Vi` produced a tooltip with two bands and real translations ("we · pronoun", "Wir") at 13px, one word marked selected, and the video auto-paused on hover. Captions advance correctly — 11 distinct cues tracked in step with playback.*
- [x] 3.2 Confirm hover works even when the pointer is over the region shared with the scrubber/controls bar (the occlusion case this adapter exists to handle) — not just when controls are hidden. *Verified: the word span resolves at index 7 of `document.elementsFromPoint`, beneath `tv-player-index-points`, `tv-player-scrubber`, `tv-player-nav-bar` and `tv-player-controls`, and the live delegated path still finds it.*
- [x] 3.3 Confirm `getVideoId()` resolves correctly (inspect via devtools or existing debug logging) against the live `tv-player[src]` attribute. *Verified: `tv-player[src]` is `nrk:program:KMTE31009621`, which the `/nrk:program:(.+)/` regex captures.*
- [ ] 3.4 Confirm navigating to a non-NRK page does not select this adapter (`SiteAdapterRegistry.getActiveAdapter()` returns a different adapter or `null` as appropriate). *Partly covered: YouTube was exercised in the same session and used its own adapter (direct hover, its own selectors, 13 word spans, working tooltip), so NRK's `isMatch()` is not over-matching. A dedicated non-video page was not checked.*
- [x] 3.5 Regression-check the shared splitter change on a direct-hover site. *Verified on YouTube: 13 word spans split correctly from `.ytp-caption-segment`, 0 nested word spans, hover produced a tooltip with two bands and real translations ("after · adverb", "Nach").*
- [ ] 3.6 Regression-check Cineby and Netflix, the other two sites the shared splitter change affects. *Not done — no access to either in this session. Netflix needs a login; Cineby was not exercised.*

## 4. Housekeeping

- [x] 4.1 Run the project's lint/typecheck (whatever `package.json` scripts the repo already uses for the extension) and fix any issues in the new file. (`tsc --noEmit` clean; `npm run lint` has 12 pre-existing errors in unrelated files — none in `NrkTvSiteAdapter.ts` or `content.ts`.)
- [ ] 4.2 Archive this change (syncs `specs/site-adapters/spec.md` into `openspec/specs/` and moves the change under `openspec/changes/archive/`).
