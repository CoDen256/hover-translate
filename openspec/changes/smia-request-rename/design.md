# Design — smia-request-rename

One decision, taken in the tun design session of 2026-12-06.

## H1 — the wire body changes, nothing else

`POST /translations` carries `{query, lang_from, lang_to, provider}`.
`query` is exactly what `text` was (the hovered or typed text, unchanged);
`lang_from`/`lang_to` are exactly what `from`/`to` were (already smia's
language codes, produced by the one mapping component — that component is
untouched).

The extension does not adopt any other part of smia's unification: it
sends no `pos` hint (it has no part of speech to send — it is translating
arbitrary hovered text, not a note with a known word class) and no
article, and it ignores the new `pos`, `gender` and `sense` fields on the
response. Those remain available if a later change wants to show them.

## H2 — no compatibility shim

smia accepts only the new names (the operator chose a clean rename over a
transition period that accepts both), so the extension does not try both
spellings and does not detect the server version. The deploy order in the
proposal is what keeps the window closed.
