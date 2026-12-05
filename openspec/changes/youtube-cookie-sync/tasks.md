## 1. Manifest

- [x] 1.1 Add `cookies` permission to `manifest.json` and
      `manifest.chrome.json`.

## 2. Cookie read + format

- [x] 2.1 Implement a function that calls
      `chrome.cookies.getAll({ domain: ".youtube.com" })` and nothing
      broader. (`YoutubeCookieSyncService.readYoutubeCookies`, the one call
      site, private — nothing else in the class touches `chrome.cookies`.)
- [x] 2.2 Implement Netscape cookie-jar formatting from the
      `chrome.cookies.getAll` result (header line, tab-separated fields per
      cookie). (`YoutubeCookieSyncService.formatAsNetscapeCookieJar`.)
- [x] 2.3 Handle the empty-result case (no YouTube session) as a distinct
      "not logged in" outcome, not an error. (`sync()` returns
      `{status: "not-logged-in"}` before any network call when
      `cookies.length === 0`.)

## 3. Upload

- [x] 3.1 Reuse the existing content-service request helper
      (`StabburClient.ts` / equivalent) to `POST` the formatted body to
      `/api/enrich/manual-link/youtube-cookies`, with the existing stored
      token. (`StabburClient.syncYoutubeCookies`, built on the same
      `authorizedFetch` every other stabbur call uses.)
- [x] 3.2 Surface the three outcomes distinctly: success, not-logged-in,
      request failed (network/auth/server error). (`YoutubeCookieSyncResult`
      — `synced` / `not-logged-in` / `not-configured` / `error`; the extra
      `not-configured` state reuses `StabburNotConfiguredError`, same as
      `StabburClient.testConnection` already does.)

## 4. UI

- [x] 4.1 Add a "Sync YouTube cookies" action to the popup.
      (`BackendConfigForm.tsx`, next to "Test connection" — same place the
      operator already configures the credential this feature reuses.)
- [x] 4.2 Show success / not-logged-in / failure feedback inline, matching
      the extension's existing feedback patterns for captures. (Same
      `Alert`/`Button` pattern `BackendConfigForm` already uses for
      `smiaResult`/`stabburResult`.)
      `tsc --noEmit` clean in both `extension/` and `popup/` after these
      changes.

## 5. Verification

- [ ] 5.1 **Needs the operator — requires a real browser.** Manual test:
      logged into YouTube, content service configured and reachable — sync
      succeeds, confirm the server-side file actually changed. The
      companion `ytdlp-client-unification` endpoint now exists and was
      verified live from the server side (real upload, both shadow and
      stabbur read the same content back) — what's NOT yet verified is
      this extension's half: an actual loaded extension, a real YouTube
      login, clicking the real button.
- [ ] 5.2 **Needs the operator.** Manual test: not logged into YouTube —
      distinct "not logged in" state shown, no upload attempted.
- [ ] 5.3 **Needs the operator.** Manual test: content service
      unreachable/misconfigured — failure state shown, existing cookies
      file (if any) untouched server-side.
- [x] 5.4 Confirm no other domain's cookies are ever read (inspect the
      actual `chrome.cookies.getAll` call site, not just the manifest).
      Exactly one call site (`YoutubeCookieSyncService.readYoutubeCookies`),
      exactly one domain argument (`.youtube.com`), no wildcard, no other
      caller of `chrome.cookies` anywhere in the extension.
