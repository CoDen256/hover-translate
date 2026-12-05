## Why

The content service's YouTube-based audio capture (shadow's "Add audiobook"
from a pasted URL, stabbur's filmot clip capture) depends on a yt-dlp
cookies file to get past YouTube's bot-check. Today the only way to refresh
that file is SSHing into the server and copying it by hand — a real,
recurring piece of friction the operator already has to repeat whenever a
session cookie goes stale. The extension already runs in the operator's own
browser, already has the content service's credential configured
(`backend-configuration`), and already is a logged-in YouTube session —
it's the natural place to export fresh cookies and push them, with one
click, to wherever the content service already expects them.

## What Changes

- New `cookies` permission in the manifest, used narrowly: reading cookies
  for `youtube.com`/`.youtube.com` only, never any other domain, even though
  `host_permissions` is already `<all_urls>`.
- A new action (popup button, "Sync YouTube cookies") that reads the
  operator's current YouTube session cookies via `chrome.cookies.getAll`,
  formats them as a Netscape cookie-jar body, and `POST`s them to the
  content service's new cookie-upload route (companion change
  `ytdlp-client-unification` in the main `tun` repo defines that route) using
  the content service token the extension already stores
  (`backend-configuration`).
- No new credential storage, no new configured host — this reuses the
  content service's existing address and token entirely.
- Clear, visible feedback on success/failure (the operator needs to know
  whether the sync actually worked, not just click and hope) and an
  explicit "not logged into YouTube" state if no cookies are found.

## Capabilities

### New Capabilities
- `youtube-cookie-sync`: reading the operator's own YouTube session cookies
  from the browser and pushing them to the content service on demand.

### Modified Capabilities
(none — this doesn't change how the extension authenticates to the content
service or where its address comes from; it's a new action layered on top
of `backend-configuration`'s existing credential.)

## Impact

- `manifest.json` / `manifest.chrome.json`: add `cookies` permission.
- New background/service-worker logic: cookie read + format + upload.
- Popup UI: a new action and its result state (success / failure / "not
  logged in").
- Depends on the companion `ytdlp-client-unification` change (main `tun`
  repo) landing the receiving endpoint first — this change can be built and
  reviewed independently, but can't be exercised end-to-end until that
  endpoint exists.
