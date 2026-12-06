# Acceptance criteria — smia-request-rename

Verified against a smia built from tun's `provider-contract-unify`.

1. Hovering a Norwegian word with the extension loaded produces a tooltip
   with translations, against the upgraded smia.
2. In the browser devtools' network panel, the `POST /translations` request
   body is `{query, lang_from, lang_to, provider}` — and contains none of
   `text`, `from`, `to`.
3. Several selected providers still produce one request each, each naming
   its provider, and every candidate is shown (unchanged behaviour).
4. With the backend unreachable, the bundled fallback still answers, and a
   4xx from smia still does **not** trigger the fallback.
5. The capture surface (stabbur capture) is unaffected: creating a capture
   from a hovered word still works.
