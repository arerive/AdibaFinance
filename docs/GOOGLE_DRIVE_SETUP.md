# Google Drive / Sheets setup (one time, ~5 minutes)

The dashboard can use a **Google Sheet in your own Google Drive** as its database:
the site reads from it on load, and every **Add Entry / Mark Paid** writes straight
back into the Sheet. No server, no Apps Script deployment needed.

## 1. Create the OAuth Client ID

1. Go to <https://console.cloud.google.com/> and create (or pick) a project.
2. **APIs & Services → Library**: enable **Google Sheets API** and **Google Picker API**.
3. **APIs & Services → OAuth consent screen**: choose *External*, fill the app name,
   and add your own Google account as a **test user**.
   Under *Scopes*, add `.../auth/spreadsheets` and `.../auth/drive.file` (the picker grants per-file access only — no full-Drive read).
4. **APIs & Services → Credentials → Create Credentials → OAuth client ID**:
   - Type: **Web application**
   - **Authorized JavaScript origins** — add:
     - `https://arerive.github.io` (the live site)
     - `http://localhost:8000` (optional, for local use)
     - any other origin you serve the dashboard from
5. Copy the **Client ID** (`…apps.googleusercontent.com`).

## 2. Connect from the dashboard

1. Open the dashboard → click **Connect Google Drive** in the header.
2. Paste the Client ID → click **Sign in with Google & choose sheet**.
   (If Google shows *“unverified app”*, click **Advanced → Go to (unsafe)** —
   this is expected because the OAuth client is your own.)
3. The **Google Picker** opens → select the spreadsheet to use as the database.
4. The header button now shows the connected sheet name; all changes save to it.

## 3. Sheet layout

The dashboard uses the **first tab** of the chosen spreadsheet. Header names are
matched **flexibly** — any of these spellings work (case, spaces and punctuation
are ignored):

| Dashboard field | Accepted header names |
|---|---|
| id | `ID`, `NO` |
| date | `DATE`, `ENTRY DATE` |
| supplier | `SUPPLIER`, `SUPPLIER NAME` |
| item | `ITEM`, `DESCRIPTION ITEM`, `DESCRIPTION` |
| amount | `TOTAL`, `AMOUNT`, `AMOUNT (RM)`, `TOTAL (RM)` |
| po | `PO NUMBER`, `PO`, `PO NO` |
| voucher | `VOUCHER NUMBER`, `VOUCHER`, `VOUCHER NO` |

So a sheet like `ID | DATE | SUPPLIER | ITEM | DEPARTMENT | ACCOUNT CODE | TOTAL | PO NUMBER | VOUCHER NUMBER | DELIVERY DATE` works as-is.

**Extra columns are safe**: any column that is not one of the fields above
(e.g. `DEPARTMENT`, `ACCOUNT CODE`, `DELIVERY DATE`) is preserved untouched —
the dashboard keeps its values and writes them back on every save. New rows
added from the dashboard simply leave those columns blank until you fill them
in Google Sheets.

- Empty `voucher` (or an empty `VOUCHER NUMBER`) = **Pending Voucher**.
- Dates may be real date cells or text; several formats are recognised
  (`2026-07-03`, `28/12/2026`, `12/28/2026`, Google date serials).
- Amounts may be plain numbers or formatted text (`1,450.00`).
- The dashboard ships with **no sample data** — before a Sheet is connected it
  shows an empty state. If your Sheet is empty, add rows in Google Sheets (or
  with **+ Add Entry** in the dashboard); **Push current data to sheet** writes
  the current table into the Sheet.

## Switching Google accounts

Switching is two clicks in the dashboard — the OAuth Client ID never changes:

1. **Connect Google Drive → Disconnect** (forgets the sheet, revokes the token).
2. **Sign in with Google & choose sheet** — Google's account chooser always
   appears on this button, so pick or add any account.
3. Choose the Sheet for that account (push current data to an empty one).

Notes:
- If the consent screen is in **Testing** mode, add each new account under
  *OAuth consent screen → Audience → Test users* first (one time per account).
  Clicking **Publish app** instead lets any account sign in.
- To give several accounts the **same** dataset, share the Sheet in Google
  (Editor access) and have each account connect to that same Sheet.
- The connection is per browser; different computers connect independently.

## Notes
- Sign-in uses **Google Identity Services** in the browser; the dashboard only
  ever receives a temporary access token — Google handles authentication, and
  your password is never shared.
- Access tokens last ~1 hour; the dashboard silently renews them (a popup may
  appear if you've been away).
- The connection is remembered per browser (localStorage). Use **Disconnect**
  in the modal to forget it (and revoke the token).
- A cosmetic **passcode gate** protects the page shell (passcode set in each HTML file,
  look for `GATE_PASSCODE`). It is convenience only — real security is your Google
  account and the Sheet's sharing settings.
- The app requests the **narrowest practical scopes**: spreadsheets read/write plus
  `drive.file` (access only to files you pick in the picker), not your whole Drive.
- The alternative `apps-script/Code.gs` web-app approach still works — if both
  are configured, the interactive Drive connection takes priority.
