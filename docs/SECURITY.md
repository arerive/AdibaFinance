# Security model

## Where the data lives
- **On your own PC only.** The site runs via the localhost server
  (`docs/server.py`, binds `127.0.0.1`). Your database is the linked
  file you choose (`docs/data/database.xlsx` / `.csv`, or the file
  named by `FINANCE_DB_FILE`) or `docs/data/procurement.json`.
  Browser CSV/Excel imports are parsed locally and cached only in
  that browser's localStorage. Nothing is uploaded anywhere, and
  there is no account or sign-in anymore (Google Drive connection
  was removed).

## Authentication
- None needed: the server listens on `127.0.0.1` (this PC only), so
  anyone who can use your PC/browser can open the dashboard.
  Set `HOST=0.0.0.0` only if you intentionally want LAN access.
- The optional passcode gate (`GATE_PASSCODE` in each HTML file) is
  cosmetic — it hides the UI from casual onlookers but provides no
  real protection.

## Import / export safety
- CSV/Excel imports are parsed locally in the browser with size
  (10 MB) and row (50,000) caps; cells are HTML-escaped at render,
  so imported markup stays inert text.
- CSV exports neutralize spreadsheet formulas (cells starting with
  `= + - @` are prefixed), so exported files can't execute anything
  when opened in Excel/Sheets.
- Linked-file writes are atomic (temp file + rename).

## Notes
- Keep a backup of your database file — dashboard edits rewrite it
  in place.
- The dormant Apps Script web-app hook (`SHEETS_WEB_APP_URL`, empty
  by default) is unused unless you configure it yourself.
