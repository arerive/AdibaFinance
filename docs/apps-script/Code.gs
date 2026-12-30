/**
 * Procurement & Voucher Spend Dashboard — Google Sheets data backend
 * =====================================================================
 *
 * This script turns a Google Sheet (stored in your Google Drive) into the
 * dashboard's live data API. The website reads records from the Sheet and
 * saves Add Entry / Mark Paid changes back into it.
 *
 * HOW TO INSTALL (one time, ~2 minutes)
 * -------------------------------------
 * 1. Create a Google Sheet: https://sheets.new  (e.g. name it "Procurement Data")
 * 2. In the Sheet: Extensions → Apps Script
 * 3. Delete the placeholder code, paste ALL of this file, then save (Ctrl+S)
 * 4. Click "Deploy" → "New deployment"
 *    - Gear icon ⚙ → choose "Web app"
 *    - Description: Procurement dashboard API
 *    - Execute as: Me
 *    - Who has access: Anyone        ← required so the public site can call it
 * 5. Click "Deploy", authorize when prompted
 *    ("Advanced → Go to <project> (unsafe)" is normal — it is your own script)
 * 6. Copy the "Web app" URL (it ends in /exec) and give it to your Arena
 *    agent — it will be wired into index.html as SHEETS_WEB_APP_URL.
 *
 * DATA FORMAT (Sheet tab named "Procurement", first row = headers)
 * ---------------------------------------------------------------
 * | id | date | supplier | item | amount | po | voucher |
 * - date: yyyy-MM-dd (real dates or text both work)
 * - amount: number (RM)
 * - voucher: empty = Pending Voucher
 *
 * API
 * ---
 * GET  <web-app-url>                -> JSON array of records
 * POST <web-app-url>  body: {"records":[...]}  -> replaces all rows
 */

var SHEET_NAME = 'Procurement';
var HEADERS = ['id', 'date', 'supplier', 'item', 'amount', 'po', 'voucher'];

function getSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME);
    sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]).setFontWeight('bold');
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function dateStr_(v) {
  if (v instanceof Date) {
    return Utilities.formatDate(v, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  }
  return String(v == null ? '' : v).trim();
}

function rowsToRecords_(values) {
  if (!values || values.length < 2) return [];
  var headers = values[0].map(function (h) { return String(h).trim().toLowerCase(); });
  var col = function (name) { return headers.indexOf(name); };
  var iId = col('id'), iDate = col('date'), iSup = col('supplier'), iItem = col('item'),
      iAmt = col('amount'), iPo = col('po'), iVch = col('voucher');
  var records = [];
  for (var i = 1; i < values.length; i++) {
    var row = values[i];
    var empty = row.every(function (c) { return String(c).trim() === ''; });
    if (empty) continue;
    var id = iId >= 0 ? row[iId] : '';
    records.push({
      id: id === '' ? i : id,
      date: dateStr_(iDate >= 0 ? row[iDate] : ''),
      supplier: String(iSup >= 0 ? row[iSup] : '').trim(),
      item: String(iItem >= 0 ? row[iItem] : '').trim(),
      amount: Number(iAmt >= 0 ? row[iAmt] : 0) || 0,
      po: String(iPo >= 0 ? row[iPo] : '').trim(),
      voucher: iVch >= 0 ? String(row[iVch] || '').trim() : ''
    });
  }
  return records;
}

function recordToRow_(r) {
  return [
    r.id != null ? r.id : '',
    r.date || '',
    r.supplier || '',
    r.item || '',
    Number(r.amount) || 0,
    r.po || '',
    r.voucher || ''
  ];
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

/** GET <web-app-url>  (or ?action=read) -> all records as a JSON array */
function doGet(e) {
  var sheet = getSheet_();
  var records = rowsToRecords_(sheet.getDataRange().getValues());
  return json_(records);
}

/**
 * POST <web-app-url>
 * Body: JSON string of the form {"records": [ {id,date,supplier,item,amount,po,voucher}, ... ]}
 * NOTE: the site sends Content-Type: text/plain (Apps Script cannot answer
 * CORS preflights), so read the raw body with e.postData.contents.
 */
function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(30000); // avoid concurrent writes clobbering each other
  try {
    var body = JSON.parse(e.postData.contents || '{}');
    var records = body.records;
    if (!Array.isArray(records)) {
      return json_({ ok: false, error: 'Expected body {"records":[...]}' });
    }
    var sheet = getSheet_();
    sheet.clearContents();
    sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]).setFontWeight('bold');
    if (records.length > 0) {
      var rows = records.map(recordToRow_);
      sheet.getRange(2, 1, rows.length, HEADERS.length).setValues(rows);
    }
    sheet.setFrozenRows(1);
    SpreadsheetApp.flush();
    return json_({ ok: true, count: records.length });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

/** Optional helper: run once from the editor to pre-create the tab + headers. */
function setupSheet() {
  getSheet_();
}
