## Why

smia renames the request fields of **every** lookup kind so they share one
vocabulary: the identifying field becomes `query`, and `/translations`
names its languages `lang_from` and `lang_to`. The decision is recorded in
`tun`'s `smia/openspec/changes/provider-contract-unify` (design D2c), part
of batch `shadow-smia-pronunciation`, package *smia provider data, PoS
ownership & responses*.

hover-translate posts `{text, from, to, provider}`
(`extension/src/common/translators/SmiaClient.ts`). After smia's change
that request fails outright, so the operator chose to fix the extension
**inside the same batch** rather than leave a window where hovering a word
errors. hover-translate stays an external client (D154); this is only the
one-line request-shape migration.

The response additions in the same smia change (`pos` as a list, `gender`
as an article, `sense`) are additive and read by nothing here —
hover-translate reads `text` and `context`, which are unchanged.

## What Changes

- `SmiaClient.translate` sends `{query, lang_from, lang_to, provider}`.
  Its `TranslateParams` keeps its own names or renames with it (a local
  choice); the wire body is what must change.
- No change to caching, provider selection, abort handling, the fallback
  rule, or the language-code mapping component.

## Capabilities

### Modified Capabilities
- `smia-translation`: the wire field names of a translation request.

## Impact

- `extension/src/common/translators/SmiaClient.ts` and its tests.
- **Deploy order:** smia must be deployed **before** a rebuilt extension is
  loaded (the old extension breaks the moment smia renames, the new
  extension breaks against an un-upgraded smia). The batch's
  `OPERATOR-CHECKLIST.md` carries the step.
- The `tun` superproject's submodule pointer for `hover-translate` is
  bumped to the commit that lands this.
