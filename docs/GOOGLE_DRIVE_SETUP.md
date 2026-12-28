# Google Drive / Sheets setup (one time, ~5 minutes)

The dashboard can use a **Google Sheet in your own Google Drive** as its database:
the site reads from it on load, and every **Add Entry / Mark Paid** writes straight
back into the Sheet. No server, no Apps Script deployment needed.

## 1. Create the OAuth Client ID

1. Go to <https://console.cloud.google.com/> and create (or pick) a project.
2. **APIs & Services → Library**: enable **Google Sheets API** and **Google Picker API**.
3. **APIs & Services → OAuth consent screen**: choose *External*, fill the app name,
   and add your own Google account as a **test user**.
   Under *Scopes*, add `.../auth/spreadsheets` and `.../auth/drive.readonly`.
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

The dashboard uses the **first tab** of the chosen spreadsheet:

| id | date       | supplier          | item                        | amount | po           | voucher     |
|----|------------|-------------------|-----------------------------|--------|--------------|-------------|
| 1  | 2026-07-03 | TechNova Sdn Bhd  | Laser Printer Maintenance   | 1450   | PO-2026-1001 | VCH-2607-01 |
| 2  | 2026-07-10 | Apex Office Supply| A4 Paper (50 Reams)         | 725    | PO-2026-1002 | VCH-2607-02 |

- Column names in row 1 are matched case-insensitively; missing `voucher`
  (or an empty one) = **Pending Voucher**.
- If the Sheet is empty, click **Push current data to sheet** in the modal to
  seed it with everything currently in the table.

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
- The alternative `apps-script/Code.gs` web-app approach still works — if both
  are configured, the interactive Drive connection takes priority.
