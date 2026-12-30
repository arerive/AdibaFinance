# Security model

## Where the data lives
- **Only in your Google Sheet** on your Google Drive. The website (GitHub Pages)
  ships **no data at all** — opening it without connecting shows an empty state.
- The browser pulls the data from Google's Sheets API with **your** OAuth token
  and pushes edits back the same way. No server of ours ever stores or proxies
  the data. The optional `server.py` dev backend (empty dataset, no auth) is
  **for local testing only** — never expose it publicly.

## Authentication
- **Delegated entirely to Google** (OAuth 2.0 via Google Identity Services).
  Passwords never touch this site; tokens live ~1 hour in browser memory only
  (never written to localStorage, never sent anywhere except Google endpoints).
- Only the origin allowlist on the OAuth client (`arerive.github.io`,
  `localhost`) can start a sign-in flow.

## Scopes (least privilege)
- `https://www.googleapis.com/auth/spreadsheets` — read/write sheets.
- `https://www.googleapis.com/auth/drive.file` — **per-file** access: the app
  can only touch files you explicitly pick in the Drive picker. No whole-Drive
  visibility. (Narrowed from `drive.readonly` on 2026-12-28; reconnect once to
  grant the new scope.)

## Access control
- Fully inherited from Google: whoever has Editor on the "Database" Sheet can
  read/write it; Viewers can read. Manage in Google Drive sharing or at
  myaccount.google.com/permissions (revoke "Procurement Dashboard" anytime).

## Page shell gate (cosmetic)
- Pages ask for a passcode per browser session (`GATE_PASSCODE` constant in
  each HTML file). This hides the UI from casual onlookers but provides **no
  real protection** — the code is public, and the data itself is never on the
  page anyway. Real security = your Google account + Sheet sharing.

## Audit trail
- No dashboard-level logging; use Google Sheets **File → Version history**
  for a complete per-user edit history.

## Known limitations
- No app-level user accounts/roles; "login" *is* Google.
- If you publish the OAuth consent app to production, any Google account can
  authorize — but they still only ever see sheets shared with them.
