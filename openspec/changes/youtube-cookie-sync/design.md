## Context

`backend-configuration` already establishes: one operator-configured host,
one bearer token per backend service, stored in local (not synced) browser
storage, never baked in at build time. The content service (stabbur) is
getting a new route in the companion `ytdlp-client-unification` change:
`POST /api/enrich/manual-link/youtube-cookies`, accepting a raw
Netscape-format cookie-jar body, authenticated the same way every other
content-service request from this extension already is.

This change is the write side of that contract's caller: read the
operator's real YouTube session cookies out of the browser and deliver them.

## Goals / Non-Goals

**Goals:**
- Replace "SSH in, `scp` a cookies.txt" with "click a button in the
  extension you already have open."
- Keep the cookie read scoped to exactly `youtube.com` — the `cookies`
  permission is powerful (any domain), the *usage* should not be.
- Give the operator clear feedback: synced / not logged in / upload failed.

**Non-Goals:**
- Not automatic/periodic sync on a timer in this iteration — `chrome.alarms`
  background refresh is a plausible future addition, left out here to keep
  the first version a simple, auditable, operator-initiated action.
- Not designing the receiving endpoint — that's `ytdlp-client-unification`
  in the main repo.
- Not handling multiple Google accounts / profile switching specially —
  whichever YouTube session is currently active in the browser is what gets
  exported, same as `--cookies-from-browser` would behave.

## Decisions

### D1 — Manual trigger (popup button), not a background timer

A visible, operator-initiated action makes it obvious when a sync happened
and makes failures visible at the moment they're actionable, rather than
silently failing in a service worker with no one watching. Alternative
considered: a periodic `chrome.alarms` sync — deferred, not rejected; can be
added later without changing the underlying read/format/upload logic, once
the manual path has proven itself.

### D2 — Cookie read is scoped in code, not just by the user's trust

`chrome.cookies.getAll({ domain: ".youtube.com" })` only — the manifest's
`cookies` permission is domain-agnostic once granted, so the scoping
discipline has to live in the code that calls it, and should be easy to spot
in review (one call site, one domain argument, no wildcard).

### D3 — Netscape cookie-jar format, built here, not deferred to the server

The extension formats the `chrome.cookies.getAll` result into the exact
text format yt-dlp's `--cookies` flag expects
(`# Netscape HTTP Cookie File` header, tab-separated
domain/flag/path/secure/expiry/name/value per line) before sending. The
server-side route (companion change) treats the body as opaque text to
write verbatim — keeping the format-specific logic in one place (here,
where the source data already is) rather than teaching the server
`chrome.cookies`' JSON shape.

### D4 — Reuses the existing content-service token; no new credential

The upload goes to the content service's already-configured host/token
exactly like a capture does today. No new settings UI field, no new stored
credential — if the operator can already capture to the content service,
they can already sync cookies.

### D5 — Explicit "not logged in" state

If `chrome.cookies.getAll` returns no YouTube session cookies at all, this
is reported distinctly from an upload failure — the fix for "not logged in"
(log into youtube.com) is different from the fix for "upload failed"
(check the content service is reachable), and conflating them would send
the operator chasing the wrong thing.

## Risks / Trade-offs

- **[Risk] The `cookies` permission is a sensitive, visible addition** to
  the extension's permission set (relevant if this is ever reviewed for
  store distribution). → Mitigation: this is an operator's own tool reaching
  an operator's own server with the operator's own session — not a
  third-party-facing distribution concern today, but D2's code-level
  scoping is what would make that case if it ever needs making.
- **[Risk] A stale "success" toast if the content service accepts the
  upload but the cookies turn out to be already-expired** (upload succeeds,
  extraction still fails later). → Mitigation: out of scope for this
  change — the shared client's error surfacing (companion change) is what
  makes that failure diagnosable when it happens; this change can't
  validate cookie *validity*, only that the upload succeeded.
- **[Trade-off] No periodic refresh (D1)** means a cookie going stale
  between manual syncs still causes a capture failure that prompts the
  operator to come back and click sync again, rather than it happening
  invisibly. Accepted as the simpler, more auditable starting point.

## Open Questions

- Whether to add periodic `chrome.alarms` sync later, and if so, how often
  — left for a future change once the manual flow has been used for a
  while.
