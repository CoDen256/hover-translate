## Context

Three adapters already exist (`NetflixSiteAdapter`, `YouTubeSiteAdapter`,
`CinebySiteAdapter`), all implementing `ISiteAdapter` and registered in
`content.ts`. Adding a site is meant to be additive — no shared code should
need to change. This document only needs to record the one non-obvious
decision: which hover-detection strategy NRK needs, and why. Everything else
about this change follows the existing three adapters' shape directly.

All claims below were verified live against
`https://tv.nrk.no/serie/folkeopplysningen/sesong/2022/episode/KMTE31009621`,
not inferred from static markup.

## Goals / Non-Goals

**Goals:**
- Support subtitle hover-translate on tv.nrk.no using the existing adapter
  contract, with no changes to shared hover/mutation-observer code.

**Non-Goals:**
- Retroactively specifying the three existing adapters (Netflix, YouTube,
  Cineby) in detail — this change only adds requirements for what's new.
- ~~Any change to `DelegatedHoverHandler`, `MutationObserverService`, or
  `subtitleCore`~~ — **this non-goal did not survive live verification. A
  change to `subtitleCore` turned out to be mandatory; see "Corrections after
  live verification" below.**

## Decisions

### Use `usePointerDelegation: true`, not direct per-span listeners

NRK's caption span (`.tv-player-subtitle-text`) is inside
`tv-player-subtitles`, which sits in the same DOM region as
`tv-player-controls` (scrubber, index points, nav bar). Live testing showed:

- With the caption span's inherited `pointer-events: none` left alone, it
  does not appear in `elementsFromPoint()`'s hit-test stack at all — not
  just buried, genuinely absent.
- Forcing `pointer-events: auto !important` on the span and its wrapper div
  makes it appear in the stack, but at position ~8, under
  `tv-player-index-points` → `tv-player-scrubber` → `tv-player-nav-bar` →
  `tv-player-controls`. `elementFromPoint()` (singular) — what direct
  `pointerenter`/`pointerleave` listeners rely on — always resolves to one
  of those overlay layers, never the span.
- `DelegatedHoverHandler.wordSpanAt()` already scans the *entire*
  `elementsFromPoint()` stack for the injected word-span class, not just the
  top hit, so it finds the (style-overridden) span at position ~8 without
  any new code.

**Alternative considered**: direct listeners (`DirectHoverHandler`, used by
YouTube/Cineby). Rejected — confirmed live that `elementFromPoint` never
resolves to the caption span regardless of `pointer-events`, so direct
`pointerenter` would simply never fire.

### Force `pointer-events: auto` via `styles`, on both the window and the segment

Mirrors `CinebySiteAdapter`, which overrides both its wrapper div and its
segment class for the same reason. Confirmed live that overriding only the
segment is not enough to reason about in isolation — both were set
together in the passing test, so both are kept to avoid relying on an
unverified partial case.

### Parse `getVideoId()` from `tv-player[src]`

Live-confirmed attribute shape: `src="nrk:program:KMTE31009621"`. Regex
`/nrk:program:(.+)/` captures the id, directly analogous to
`YouTubeSiteAdapter`'s `?v=` query-param parsing.

## Risks / Trade-offs

- [Risk] NRK could change `tv-player-controls`' stacking or add another
  overlapping layer, pushing the caption span deeper in the hit-test stack
  or changing which custom elements appear above it. → Mitigation: none
  needed structurally — `wordSpanAt()` scans the whole stack regardless of
  depth; only a *different* occlusion mechanism (e.g. a shadow-DOM boundary
  that stops `elementsFromPoint` from descending at all) would break this,
  and that would affect all adapters equally, not just NRK's.
- [Risk] The single-span-per-cue shape (`.tv-player-subtitle-text` holding
  full raw text) is standard and handled by existing
  `subtitleCore.splitCaptionIntoSpans()`, so no new risk here — noted only
  because it was verified, not assumed.

## Migration Plan

Purely additive: new file + one registration call. No rollback concerns
beyond reverting the commit; no data migration involved.

## Corrections after live verification

Verified 2026-11-27 against the same episode, with the adapter built, staged
and loaded. Three of this document's claims were wrong. The adapter's shape
(`usePointerDelegation`, the selectors, `getVideoId`) is confirmed correct;
what follows corrects everything else.

### C1 — `splitCaptionIntoSpans` destroyed NRK's subtitle renderer

**The adapter did not merely fail to add hover — it broke NRK's subtitles
outright.** Captions froze on the first cue and never recovered, with or
without the tooltip, and the console carried:

```
TypeError: Cannot read properties of null (reading 'insertBefore')
    at e._insert (vendor-…js)
    at TvSubtitlesElement.updated (player-…js)
```

`tv-player-subtitles` is a **Lit** component. Lit brackets its child parts
with `<!--?lit$690600023$-->` marker comments, and the caption text's part
markers sit **inside** the `.tv-player-subtitle-text` span. The old
`splitCaptionIntoSpans` did `captionSegment.textContent = ""`, which deleted
those markers; Lit's next render then dereferenced a `null` `parentNode` and
the component died permanently. Measured before the fix: **2 DOM writes in 30
seconds** (the segment appearing, then one OSD cue), while the track had 97
cues and kept activating them — the cue text existed in `textTracks` and
nowhere in the DOM.

Fixed by replacing text nodes **in place** (`splitTextNodesInPlace`) instead
of rebuilding the segment's children: comments and other nodes are left
untouched, and moving a node preserves its identity, so a framework's
references stay valid. Nested inline wrappers (`<i>`, `<b>`) are now recursed
into rather than flattened, and already-split spans are skipped so in-place
splitting cannot nest word spans without bound.

This is a change to shared code, which this document originally ruled out. It
was unavoidable: no adapter-level setting can stop the shared splitter from
wiping the segment it is pointed at.

After the fix, measured: **11 distinct captions advancing in step with the
video** (0.7s → 2.5 → 8.1 → 11 → 14.2 → 18 → 21.5 → 25.3 → 34 → 37.1 → 41.8),
each re-split into word spans, Lit markers present on every frame, and **no
exception in a clean run**.

### C2 — the `pointer-events` override needed `!important`

The styles block was written without `!important`, mirroring
`CinebySiteAdapter`. Measured live: `tv-player-subtitles > div` computed
`pointer-events: none`. NRK sets a `pointer-events-none` utility **class** on
that div, and a class (0,1,0) outranks a two-type-selector rule (0,0,2), so
the window half of the override was silently inert. `NetflixSiteAdapter` —
the other delegated site — already uses `!important` for the same reason.

Consequence while inert: the window-level `pointerenter`/`pointerleave`
(video pause/resume) and `wheel` (scroll-to-replay) listeners that
`MutationObserverService` attaches to the caption window could never fire.
Hover itself still worked, because the delegated `pointermove` path pauses the
video itself. So this document's claim that "overriding only the segment is
not enough … both were set together in the passing test" is wrong in an
instructive way: only the *segment* override ever applied, and hover passed
anyway.

Now `pointer-events: auto !important`; measured after the fix:
`pe_window: auto`, `pe_segment: auto`.

### C3 — the stack-scanning credit belongs to `MutationObserverService`

This document credited `DelegatedHoverHandler.wordSpanAt()`. That class is
**dead code**: `createHoverHandler` has no caller anywhere in
`extension/src`, and the only `new DelegatedHoverHandler(...)` lives inside
that uncalled factory. The live delegated path is
`MutationObserverService.handleDocumentPointerMove`, which does scan the
whole `document.elementsFromPoint()` stack with `.find()` — so the
*capability* claim was right and the attribution was wrong.

Measured live: with the segment override applied, the word span sits at
**index 7** of the hit-test stack, under `tv-player-index-points`,
`tv-player-scrubber`, `tv-player-nav-bar` and `tv-player-controls` — exactly
the occlusion this adapter exists to handle — and the live path finds it.
