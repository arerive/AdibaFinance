"use strict";
/* Static (GitHub Pages) version of the Finance Dashboard.
   No server: Excel/CSV files are parsed in the browser with the
   vendored SheetJS library, and Google Sheets are fetched directly
   from the browser via their export/gviz links.
   The frontend hardcodes NOTHING about the data — headers, KPIs
   and charts are generated from whatever source is connected. */

/* ================= pure helpers (also used by the Node test) ================= */
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const fmtMoney = (v) =>
  v == null ? "—" : "RM " + Number(v).toLocaleString("en-MY", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmtNum = (v) =>
  v == null ? "—" : Number(v).toLocaleString("en-MY", { maximumFractionDigits: 2 });
const isMoneyCol = (name) => /amount|balance|price|cost|salary|budget|spent|total|revenue|income/i.test(name);

function tryFloat(v) {
  if (typeof v === "number") return v;
  if (typeof v === "boolean" || v == null) return NaN;
  const s = String(v).trim().replace(/,/g, "").replace(/^(RM|MYR|\$|£|€)\s*/i, "").replace(/%$/, "");
  const n = Number(s);
  return s === "" ? NaN : n;
}
const ISO_DATE_RE = /^\d{4}[-/]\d{1,2}([-/]\d{1,2})?([ T]\d{1,2}:\d{2}.*)?$/;
const US_DATE_RE = /^\d{1,2}[-/]\d{1,2}[-/]\d{2,4}$/;
const isDateVal = (v) =>
  v instanceof Date ||
  (typeof v === "string" && (ISO_DATE_RE.test(v.trim()) || US_DATE_RE.test(v.trim())));

function classifyColumn(values) {
  const sample = values.filter((v) => v !== null && v !== "" && v !== undefined).slice(0, 200);
  if (!sample.length) return "text";
  if (sample.every(isDateVal)) return "date";
  if (sample.every((v) => !Number.isNaN(tryFloat(v)))) return "numeric";
  return "text";
}

const pad2 = (n) => String(n).padStart(2, "0");
function normalizeCell(v) {
  if (v === null || v === undefined) return null;
  if (v instanceof Date) {
    return (v.getHours() || v.getMinutes() || v.getSeconds())
      ? `${v.getFullYear()}-${pad2(v.getMonth() + 1)}-${pad2(v.getDate())} ${pad2(v.getHours())}:${pad2(v.getMinutes())}:${pad2(v.getSeconds())}`
      : `${v.getFullYear()}-${pad2(v.getMonth() + 1)}-${pad2(v.getDate())}`;
  }
  if (typeof v === "boolean") return String(v);
  if (typeof v === "number") return v;
  const s = String(v).trim();
  return s === "" ? null : s;
}

function safeHeaders(raw) {
  const seen = new Map(), out = [];
  raw.forEach((h, i) => {
    let name = String(h ?? "").replace(/\s+/g, " ").trim() || `column_${i + 1}`;
    if (seen.has(name)) { const n = seen.get(name) + 1; seen.set(name, n); name = `${name}_${n}`; }
    else seen.set(name, 1);
    out.push(name);
  });
  return out;
}

/* Array-of-arrays (SheetJS output) -> {name, headers, rows}.
   Header row = first row with >= 2 filled cells (skips title rows). */
function aoaToDataset(name, aoa) {
  const rowsA = (aoa || []).filter((r) => Array.isArray(r));
  const filled = (r) => r.filter((v) => normalizeCell(v) !== null).length;
  let headerIdx = rowsA.findIndex((r) => filled(r) >= 2);
  if (headerIdx === -1) headerIdx = rowsA.findIndex((r) => filled(r) >= 1);
  if (headerIdx === -1) return null;
  let width = 0;
  for (let r = headerIdx; r < rowsA.length; r++)
    for (let c = rowsA[r].length - 1; c >= width; c--)
      if (normalizeCell(rowsA[r][c]) !== null) { width = c + 1; break; }
  if (!width) return null;
  const headers = safeHeaders(Array.from({ length: width }, (_, i) => normalizeCell(rowsA[headerIdx][i]) ?? ""));
  const rows = [];
  for (let r = headerIdx + 1; r < rowsA.length; r++) {
    const row = Array.from({ length: width }, (_, i) => normalizeCell(rowsA[r][i]));
    if (row.some((v) => v !== null)) rows.push(row);
  }
  return { name: String(name || "Sheet"), headers, rows };
}

function datasetsFromWorkbook(wb) {
  const XLSX = globalThis.XLSX;
  if (!XLSX) throw new Error("Excel parser (SheetJS) failed to load.");
  const out = [];
  for (const sheetName of wb.SheetNames) {
    const aoa = XLSX.utils.sheet_to_json(wb.Sheets[sheetName], { header: 1, raw: true, defval: null });
    const ds = aoaToDataset(sheetName, aoa);
    if (ds) out.push(ds);
  }
  return out;
}
function parseArrayBuffer(buf) {
  const XLSX = globalThis.XLSX;
  if (!XLSX) throw new Error("Excel parser (SheetJS) failed to load.");
  return datasetsFromWorkbook(XLSX.read(new Uint8Array(buf), { type: "array", cellDates: true }));
}
function parseCsvText(text) {
  const XLSX = globalThis.XLSX;
  if (!XLSX) throw new Error("Excel parser (SheetJS) failed to load.");
  return datasetsFromWorkbook(XLSX.read(String(text), { type: "string", cellDates: true }));
}

/* Native CSV parser (no SheetJS needed for .csv): BOM, quoted commas,
   "" escaped quotes, embedded newlines. Cells stay inert data — they
   are escaped when rendered, and neutralized on export below. */
function parseCsvNative(text) {
  let t = String(text ?? "");
  if (t.charCodeAt(0) === 0xFEFF) t = t.slice(1);
  const rows = [];
  let row = [], field = "", inQuotes = false;
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (inQuotes) {
      if (ch === '"') {
        if (t[i + 1] === '"') { field += '"'; i++; } else inQuotes = false;
      } else field += ch;
    } else if (ch === '"' && field === "") {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field); field = "";
    } else if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && t[i + 1] === "\n") i++;
      row.push(field); field = ""; rows.push(row); row = [];
    } else field += ch;
  }
  if (inQuotes) throw new Error("CSV has an unclosed quote (\") — the file may be truncated or malformed.");
  if (field !== "" || row.length) { row.push(field); rows.push(row); }
  const nonEmpty = rows.filter((r) => r.some((c) => String(c).trim() !== ""));
  if (!nonEmpty.length) return null;
  const width = Math.max(...nonEmpty.map((r) => r.length));
  const headers = safeHeaders(Array.from({ length: width }, (_, i) => nonEmpty[0][i] ?? ""));
  const truncated = nonEmpty.length - 1 > LIVE_CSV_MAX_ROWS;
  const dataRows = nonEmpty.slice(1, 1 + LIVE_CSV_MAX_ROWS).map((r) =>
    Array.from({ length: width }, (_, i) => {
      const v = String(r[i] ?? "").trim();
      if (v === "") return null;
      const n = tryFloat(v);
      return Number.isNaN(n) ? v : n;
    }));
  return { headers, rows: dataRows, truncated };
}
/* Formula-injection guard for exported CSVs opened in Excel/Sheets */
function neutralizeCsvFormula(v) {
  const s = String(v ?? "");
  return /^[=+\-@\t\r]/.test(s) || /^\s*[=+\-@]/.test(s) ? "'" + s : s;
}
function buildCsvExportText(headers, rows) {
  const cell = (v) => {
    const s = neutralizeCsvFormula(v == null ? "" : String(v));
    return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  return [headers, ...rows].map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}

function parseGoogleUrl(url) {
  const u = String(url || "").trim();
  if (/^[A-Za-z0-9_-]{20,}$/.test(u)) return { id: u, gid: 0, published: false };
  const m = u.match(/\/spreadsheets\/d\/(e\/)?([^/\s?#]+)/);
  if (!m) throw new Error("That doesn't look like a Google Sheet link. Paste the full URL from the browser address bar, e.g. https://docs.google.com/spreadsheets/d/<id>/edit…");
  const g = u.match(/[?#&]gid=(\d+)/);
  return { id: m[2], gid: g ? Number(g[1]) : 0, published: Boolean(m[1]) };
}

function parseGvizText(text, fallbackName) {
  const start = String(text).indexOf("{"), end = String(text).lastIndexOf("}");
  if (start === -1 || end === -1) throw new Error("Unexpected response from Google Sheets");
  const json = JSON.parse(String(text).slice(start, end + 1));
  const table = json.table || {};
  const convert = (cell, type) => {
    if (!cell) return null;
    let v = cell.v ?? cell.f ?? null;
    if (typeof v === "string") {
      const dm = v.match(/Date\((\d+),(\d+),(\d+)(?:,(\d+),(\d+),(\d+))?\)/);
      if (dm) {
        v = dm[4] ? `${dm[1]}-${pad2(+dm[2] + 1)}-${pad2(dm[3])} ${pad2(dm[4])}:${pad2(dm[5] || 0)}:${pad2(dm[6] || 0)}`
                  : `${dm[1]}-${pad2(+dm[2] + 1)}-${pad2(dm[3])}`;
      }
    }
    return v;
  };
  const cols = (table.cols || []).map((c) => String(c.label || c.id || ""));
  const dataRows = (table.rows || []).map((r) => (r.c || []).map((cell, i) => convert(cell, (table.cols || [])[i]?.type)));
  const generic = cols.every((c) => /^[A-Z]+$/.test(c));
  const aoa = generic || !cols.length ? dataRows : [cols, ...dataRows];
  return aoaToDataset(fallbackName, aoa);
}

const PRIVATE_MSG = "Make sure the sheet is shared as “Anyone with the link can view” (Share button) — or download it as .xlsx (File → Download) and upload the file below instead.";
async function fetchGoogleDatasets(url) {
  const { id, gid, published } = parseGoogleUrl(url);
  const errors = [];
  const isHtml = (t) => /^\s*(<!doctype|<html)/i.test(t);

  const attempts = [];
  if (!published) attempts.push(async () => {
    const res = await fetch(`https://docs.google.com/spreadsheets/d/${id}/export?format=xlsx&gid=${gid}`);
    if (!res.ok) throw new Error(`export xlsx HTTP ${res.status}`);
    const buf = await res.arrayBuffer();
    const head = new TextDecoder().decode(new Uint8Array(buf.slice(0, 256)));
    if (isHtml(head)) throw new Error("sheet is private");
    const ds = parseArrayBuffer(buf);
    if (!ds.length) throw new Error("no sheets/headers found in workbook");
    return ds;
  });
  attempts.push(async () => {
    const u = published
      ? `https://docs.google.com/spreadsheets/d/e/${id}/pub?gid=${gid}&single=true&output=csv`
      : `https://docs.google.com/spreadsheets/d/${id}/export?format=csv&gid=${gid}`;
    const res = await fetch(u);
    if (!res.ok) throw new Error(`export csv HTTP ${res.status}`);
    const text = await res.text();
    if (isHtml(text)) throw new Error("sheet is private");
    const ds = parseCsvText(text);
    if (ds.length === 1) ds[0].name = `sheet_${gid}`;
    if (!ds.length) throw new Error("no data in csv export");
    return ds;
  });
  attempts.push(async () => {
    const u = `https://docs.google.com/spreadsheets/d/${id}/gviz/tq?tqx=out:json&gid=${gid}`;
    const res = await fetch(u);
    if (!res.ok) throw new Error(`gviz HTTP ${res.status}`);
    const ds = parseGvizText(await res.text(), "Google Sheet");
    if (!ds) throw new Error("empty gviz response");
    return [ds];
  });

  for (const attempt of attempts) {
    try { return await attempt(); }
    catch (e) { errors.push(e.message || String(e)); }
  }
  throw new Error(`Could not load that Google Sheet (${errors.join("; ")}). ${PRIVATE_MSG}`);
}

/* ================= stats / classification over in-memory tables ================= */
const MONEY_WORDS = ["amount", "balance", "price", "cost", "salary", "budget", "spent", "total", "revenue", "income", "value", "fee", "charge"];
function numericScore(name, distinct) {
  const n = String(name).toLowerCase();
  let s = 0;
  if (n === "id" || n.endsWith("_id")) s -= 50;
  if (MONEY_WORDS.some((w) => n.includes(w))) s += 40;
  if (distinct > 10) s += 5;
  return s;
}
function prepareTables(rawDatasets) {
  return (rawDatasets || []).filter((d) => d && d.headers?.length).map((d) => {
    const width = d.headers.length;
    const rows = (d.rows || []).map((r) => Array.from({ length: width }, (_, i) => normalizeCell(r[i])));
    const kinds = d.headers.map((_, i) => classifyColumn(rows.map((r) => r[i])));
    return { name: String(d.name || "Sheet"), headers: d.headers, rows, kinds };
  });
}
function computeStats(table) {
  const columns = table.headers.map((name, i) => {
    const values = table.rows.map((r) => r[i]);
    const present = values.filter((v) => v !== null);
    const distinct = new Set(present.map((v) => String(v))).size;
    const col = { name, kind: table.kinds[i], count: present.length, null_count: table.rows.length - present.length, distinct_count: distinct };
    if (col.kind === "numeric" && present.length) {
      const nums = present.map(tryFloat);
      col.sum = nums.reduce((a, b) => a + b, 0);
      col.avg = col.sum / nums.length;
      col.min = Math.min(...nums); col.max = Math.max(...nums);
    }
    if (col.kind !== "numeric") {
      const freq = new Map();
      present.forEach((v) => freq.set(String(v), (freq.get(String(v)) || 0) + 1));
      col.top_values = [...freq.entries()].map(([value, count]) => ({ value, count })).sort((a, b) => b.count - a.count).slice(0, 8);
    }
    return col;
  });
  const numericCols = columns.filter((c) => c.kind === "numeric" && c.count > 0);
  const numericCol = numericCols.length
    ? numericCols.reduce((best, c) => (numericScore(c.name, c.distinct_count) > numericScore(best.name, best.distinct_count) ? c : best)).name
    : null;
  const dateCol = columns.find((c) => c.kind === "date")?.name || null;
  let series = [];
  if (dateCol && numericCol) {
    const di = table.headers.indexOf(dateCol), ni = table.headers.indexOf(numericCol);
    const by = new Map();
    for (const r of table.rows) {
      if (r[di] === null) continue;
      const key = String(r[di]);
      by.set(key, (by.get(key) || 0) + (Number.isNaN(tryFloat(r[ni])) ? 0 : tryFloat(r[ni])));
    }
    series = [...by.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([label, value]) => ({ label, value }));
  }
  return { table: table.name, row_count: table.rows.length, columns, numeric_column: numericCol, date_column: dateCol, series };
}
const fmtFor = (col, v) =>
  v == null || v === "" ? "—" : col.kind === "numeric" ? (isMoneyCol(col.name) ? fmtMoney(v) : fmtNum(v)) : String(v);

/* ================= browser UI ================= */
const $ = (s) => document.querySelector(s);
const STORAGE_KEY = "finance-dashboard-live-v1";
const LIVE_MAX_FILE_BYTES = 10 * 1024 * 1024;
const LIVE_CSV_MAX_ROWS = 50000;
let datasets = [];
let currentTable = null;
let currentSource = { type: "sample", label: "Sample data", detail: "Built-in sample (connect a sheet or upload Excel)" };
let searchTimer = null, refreshTimer = null;

const SOURCE_ICONS = { sqlite: "🗄️", file: "📗", google: "📊", sample: "🧪" };
function renderSource() {
  $("#sourceBadge").textContent = `${SOURCE_ICONS[currentSource.type] || "📁"} ${currentSource.label}`;
  const synced = currentSource.last_synced ? ` · last synced ${new Date(currentSource.last_synced).toLocaleString("en-MY")}` : "";
  $("#sourceDetail").textContent = (currentSource.type === "google" ? `Google Sheet: ${currentSource.detail}` : currentSource.detail) + synced;
  if (currentSource.type === "google") $("#googleUrl").value = currentSource.detail || "";
}
function showSourceError(msg) { const el = $("#sourceError"); el.textContent = "⚠️ " + msg; el.hidden = false; }
function clearSourceError() { $("#sourceError").hidden = true; }

function saveState() {
  try {
    const payload = {
      googleUrl: currentSource.type === "google" ? currentSource.detail : "",
      source: currentSource,
      datasets: datasets.map((d) => ({ name: d.name, headers: d.headers, rows: d.rows })),
    };
    const text = JSON.stringify(payload);
    if (text.length < 4_000_000) localStorage.setItem(STORAGE_KEY, text);
  } catch (_) { /* storage unavailable/full — session-only is fine */ }
}
function loadSaved() {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || "null"); } catch (_) { return null; }
}

function setDatasets(raw, source) {
  datasets = prepareTables(raw);
  currentSource = source;
  if (!datasets.some((t) => t.name === currentTable)) currentTable = datasets[0]?.name || null;
}

function currentStats() {
  const table = datasets.find((t) => t.name === currentTable);
  return table ? { table, stats: computeStats(table) } : null;
}

function renderAll() {
  clearSourceError();
  renderSource();
  const totalCols = datasets.reduce((n, t) => n + t.headers.length, 0);
  $("#dbInfo").textContent = `${currentSource.label}: ${currentSource.detail} · ${datasets.length} tables/sheets · ${totalCols} headers auto-detected`;
  $("#tableTabs").innerHTML = datasets.length
    ? datasets.map((t) => `<button class="tab ${t.name === currentTable ? "active" : ""}" data-table="${esc(t.name)}">${esc(t.name)}<small>${t.rows.length} rows · ${t.headers.length} headers</small></button>`).join("")
    : '<p class="empty">No tables/sheets yet — connect a Google Sheet or upload an Excel file above.</p>';
  document.querySelectorAll(".tab").forEach((b) => b.addEventListener("click", () => { currentTable = b.dataset.table; renderAll(); }));

  const found = currentStats();
  if (!found) { $("#kpiRow").innerHTML = ""; return; }
  const { table, stats } = found;
  renderKpis(stats);
  renderSchema(stats);
  renderCharts(stats);
  renderDataTable(table, stats);
  $("#lastUpdated").textContent = "Updated " + new Date().toLocaleTimeString("en-MY");
}

function renderKpis(stats) {
  let numeric = stats.columns.filter((c) => c.kind === "numeric" && c.count > 0 && !/(^id$|_id$)/i.test(c.name));
  if (!numeric.length) numeric = stats.columns.filter((c) => c.kind === "numeric" && c.count > 0);
  $("#kpiRow").innerHTML = numeric.flatMap((c) => [
    `<div class="kpi"><div class="label">Σ Total · ${esc(c.name)}</div><div class="value">${esc(fmtFor(c, c.sum))}</div><div class="sub">min ${esc(fmtFor(c, c.min))} · max ${esc(fmtFor(c, c.max))}</div></div>`,
    `<div class="kpi"><div class="label">Ø Average · ${esc(c.name)}</div><div class="value">${esc(fmtFor(c, c.avg))}</div><div class="sub">${c.count} values · ${c.distinct_count} distinct</div></div>`,
  ]).join("") || `<div class="kpi"><div class="label">Rows</div><div class="value">${stats.row_count}</div><div class="sub">${esc(currentTable)}</div></div>`;
}

function renderSchema(stats) {
  $("#schemaTable tbody").innerHTML = stats.columns.map((c, i) => `<tr>
    <td>${i + 1}</td><td><strong>${esc(c.name)}</strong></td>
    <td><span class="pill ${c.kind === "text" ? "gray" : ""}">${esc(c.kind)}</span></td>
    <td>${c.count}</td><td>${c.distinct_count}</td><td>${c.null_count}</td></tr>`).join("");
}

function renderDataTable(table, stats) {
  const q = $("#search").value.trim().toLowerCase();
  const matched = q ? table.rows.filter((r) => r.some((v) => String(v ?? "").toLowerCase().includes(q))) : table.rows;
  const shown = matched.slice(0, 500);
  const colByName = Object.fromEntries(stats.columns.map((c) => [c.name, c]));
  $("#dataTable thead").innerHTML = "<tr>" + table.headers
    .map((h) => `<th class="${colByName[h]?.kind === "numeric" ? "num" : ""}">${esc(h)}</th>`).join("") + "</tr>";
  $("#dataTable tbody").innerHTML = shown.length ? shown.map((row) => "<tr>" +
    row.map((v, i) => `<td class="${table.kinds[i] === "numeric" ? "num" : ""}">${esc(fmtFor({ name: table.headers[i], kind: table.kinds[i] }, v))}</td>`).join("") + "</tr>").join("")
    : `<tr><td colspan="${table.headers.length}" class="empty">No rows${q ? " match your search" : ""}</td></tr>`;
  $("#dataTitle").textContent = `Data · ${currentTable}`;
  $("#rowInfo").textContent = `Showing ${shown.length} of ${matched.length} rows${matched.length > shown.length ? " (first 500 shown)" : ""} · ${table.headers.length} headers`;
}

function renderCharts(stats) {
  const cat = stats.columns.find((c) => c.kind === "text" && c.top_values?.length);
  if (cat) {
    $("#barChartTitle").textContent = `${currentTable} by ${cat.name}`;
    drawBars($("#barChart"), cat.top_values.map((t) => t.value), cat.top_values.map((t) => t.count));
  } else { $("#barChartTitle").textContent = "Breakdown by category"; drawEmpty($("#barChart")); }

  const num = stats.columns.find((c) => c.name === stats.numeric_column)
    || stats.columns.find((c) => c.kind === "numeric");
  if (stats.series?.length && stats.numeric_column) {
    $("#lineChartTitle").textContent = `${stats.numeric_column} over time (by ${stats.date_column})`;
    drawLine($("#lineChart"), stats.series.map((s) => s.label), stats.series.map((s) => s.value));
  } else if (num) {
    $("#lineChartTitle").textContent = `${num.name}: min / avg / max`;
    drawBars($("#lineChart"), [["min", num.min], ["avg", num.avg], ["max", num.max]].filter(([, v]) => v != null), null, true);
  } else { $("#lineChartTitle").textContent = "Trend over time"; drawEmpty($("#lineChart")); }
  $("#chartHint").textContent = `Auto-detected: category=${cat?.name || "—"} · numeric=${num?.name || "—"} · date=${stats.date_column || "—"}`;
}

function setupCanvas(cv) {
  const dpr = window.devicePixelRatio || 1, w = cv.clientWidth || 600, h = cv.height;
  cv.width = w * dpr; cv.height = h * dpr;
  const ctx = cv.getContext("2d"); ctx.scale(dpr, dpr);
  return [ctx, w, h];
}
function drawEmpty(cv) {
  const [ctx, w, h] = setupCanvas(cv);
  ctx.fillStyle = "#6b7a8d"; ctx.font = "14px system-ui"; ctx.textAlign = "center";
  ctx.fillText("Not enough data for a chart with the current headers", w / 2, h / 2);
}
function drawBars(cv, labels, values, asPairs) {
  const labs = asPairs ? labels.map((p) => p[0]) : labels;
  const vals = asPairs ? labels.map((p) => Number(p[1]) || 0) : values;
  if (!vals.length) return drawEmpty(cv);
  const [ctx, w, h] = setupCanvas(cv);
  const pad = { l: 48, r: 12, t: 14, b: 34 }, max = Math.max(...vals, 1) * 1.1;
  const bw = (w - pad.l - pad.r) / vals.length;
  ctx.strokeStyle = "#e2e8f0"; ctx.beginPath(); ctx.moveTo(pad.l, pad.t); ctx.lineTo(pad.l, h - pad.b); ctx.lineTo(w - pad.r, h - pad.b); ctx.stroke();
  vals.forEach((v, i) => {
    const bh = ((h - pad.t - pad.b) * v) / max, x = pad.l + i * bw + bw * 0.18, y = h - pad.b - bh;
    ctx.fillStyle = "#0e9f6e"; ctx.fillRect(x, y, bw * 0.64, bh);
    ctx.fillStyle = "#17202a"; ctx.font = "11px system-ui"; ctx.textAlign = "center";
    ctx.fillText(fmtNum(v), x + bw * 0.32, y - 4);
    ctx.fillStyle = "#6b7a8d"; ctx.fillText(String(labs[i]).slice(0, 14), x + bw * 0.32, h - pad.b + 16);
  });
}
function drawLine(cv, labels, values) {
  if (!values.length) return drawEmpty(cv);
  const [ctx, w, h] = setupCanvas(cv);
  const pad = { l: 52, r: 12, t: 14, b: 34 };
  const max = Math.max(...values, 1) * 1.1, span = Math.max(values.length - 1, 1);
  const X = (i) => pad.l + (i * (w - pad.l - pad.r)) / span;
  const Y = (v) => h - pad.b - ((h - pad.t - pad.b) * v) / max;
  ctx.strokeStyle = "#e2e8f0"; ctx.beginPath(); ctx.moveTo(pad.l, pad.t); ctx.lineTo(pad.l, h - pad.b); ctx.lineTo(w - pad.r, h - pad.b); ctx.stroke();
  ctx.strokeStyle = "#0e9f6e"; ctx.lineWidth = 2.5; ctx.beginPath();
  values.forEach((v, i) => (i ? ctx.lineTo(X(i), Y(v)) : ctx.moveTo(X(i), Y(v))));
  ctx.stroke(); ctx.lineWidth = 1;
  ctx.fillStyle = "#0b7d57";
  values.forEach((v, i) => { ctx.beginPath(); ctx.arc(X(i), Y(v), 3.5, 0, 7); ctx.fill(); });
  ctx.font = "11px system-ui"; ctx.fillStyle = "#6b7a8d"; ctx.textAlign = "center";
  labels.forEach((l, i) => { if (i % Math.ceil(labels.length / 6) === 0 || i === labels.length - 1) ctx.fillText(String(l).slice(5), X(i), h - pad.b + 16); });
  const last = values.length - 1;
  ctx.textAlign = "right"; ctx.fillStyle = "#17202a"; ctx.font = "bold 12px system-ui";
  ctx.fillText(fmtNum(values[last]), X(last), Y(values[last]) - 8);
}

async function connectGoogle(url) {
  const raw = await fetchGoogleDatasets(url);
  setDatasets(raw, { type: "google", label: "Google Sheet", detail: String(url).trim(), last_synced: new Date().toISOString() });
  saveState();
  renderAll();
  return true;
}

function init() {
  $("#refreshBtn").addEventListener("click", async (e) => {
    const btn = e.currentTarget, old = btn.textContent;
    btn.disabled = true; btn.textContent = "↻ Re-syncing…";
    try {
      if (currentSource.type === "google") await connectGoogle(currentSource.detail);
      else renderAll();
      clearSourceError();
    } catch (err) { showSourceError(err.message); }
    finally { btn.disabled = false; btn.textContent = old; }
  });
  $("#search").addEventListener("input", () => { clearTimeout(searchTimer); searchTimer = setTimeout(renderAll, 200); });
  window.addEventListener("resize", () => renderAll());

  $("#googleConnectBtn").addEventListener("click", async (e) => {
    const url = $("#googleUrl").value.trim();
    if (!url) return showSourceError("Paste your Google Sheet link first.");
    const btn = e.currentTarget, old = btn.textContent;
    btn.disabled = true; btn.textContent = "Connecting…";
    try { await connectGoogle(url); }
    catch (err) { showSourceError(err.message); }
    finally { btn.disabled = false; btn.textContent = old; }
  });
  $("#googleUrl").addEventListener("keydown", (e) => { if (e.key === "Enter") $("#googleConnectBtn").click(); });

  $("#fileInput").addEventListener("change", async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    $("#uploadStatus").textContent = `Parsing ${file.name}…`;
    try {
      if (file.size > LIVE_MAX_FILE_BYTES)
        throw new Error(`That file is ${(file.size / 1024 / 1024).toFixed(1)} MB — browser import is limited to 10 MB so the tab stays responsive.`);
      let raw, truncatedNote = "";
      if (file.name.toLowerCase().endsWith(".csv")) {
        const parsed = parseCsvNative(await file.text());
        if (!parsed) throw new Error("No headers found in that CSV — the first row should contain column names.");
        raw = [{ name: file.name.replace(/\.[^.]+$/, "") || "csv_import", headers: parsed.headers, rows: parsed.rows }];
        if (parsed.truncated) truncatedNote = ` (first ${LIVE_CSV_MAX_ROWS} rows)`;
      } else {
        raw = parseArrayBuffer(await file.arrayBuffer());
      }
      if (!raw.length) throw new Error("No sheets/headers found in that file — the first row of each sheet should contain column names.");
      setDatasets(raw, { type: "file", label: file.name.toLowerCase().endsWith(".csv") ? "CSV file" : "Excel workbook", detail: file.name, last_synced: new Date().toISOString() });
      currentTable = datasets[0]?.name || null;
      saveState();
      renderAll();
      $("#uploadStatus").textContent = `✓ ${file.name} loaded in your browser — headers auto-detected${truncatedNote}`;
    } catch (err) {
      $("#uploadStatus").textContent = "";
      showSourceError(err.message);
    }
    e.target.value = "";
  });

  $("#exportCsvLiveBtn").addEventListener("click", () => {
    const table = datasets.find((t) => t.name === currentTable) || datasets[0];
    if (!table) return showSourceError("Load some data first, then export it.");
    const text = buildCsvExportText(table.headers, table.rows);
    const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `${table.name}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  $("#resetSampleBtn").addEventListener("click", () => {
    setDatasets(globalThis.SAMPLE_DATASETS || [], { type: "sample", label: "Sample data", detail: "Built-in sample (connect a sheet or upload Excel)" });
    $("#googleUrl").value = "";
    saveState();
    renderAll();
  });

  // Auto-refresh: only Google sources need re-fetching; uploads/sample are local
  refreshTimer = setInterval(async () => {
    if (!$("#autoRefresh").checked || currentSource.type !== "google") return;
    try { await connectGoogle(currentSource.detail); } catch (_) { /* keep showing last data */ }
  }, 30000);

  // ---- initial load: live Google (if saved) -> saved upload -> sample
  (async () => {
    const saved = loadSaved();
    if (saved?.googleUrl) {
      $("#googleUrl").value = saved.googleUrl;
      try { await connectGoogle(saved.googleUrl); return; }
      catch (err) {
        showSourceError(err.message + " Showing your last loaded data instead.");
        if (saved.datasets?.length) { setDatasets(saved.datasets, saved.source || currentSource); renderAll(); return; }
      }
    } else if (saved?.datasets?.length) {
      setDatasets(saved.datasets, saved.source || currentSource);
      renderAll();
      return;
    }
    setDatasets(globalThis.SAMPLE_DATASETS || [], currentSource);
    renderAll();
  })().catch((err) => { showSourceError(err.message); });
}

if (typeof document !== "undefined") init();
if (typeof module !== "undefined" && module.exports) {
  module.exports = { esc, tryFloat, isDateVal, classifyColumn, normalizeCell, safeHeaders, aoaToDataset,
    datasetsFromWorkbook, parseArrayBuffer, parseCsvText, parseCsvNative, neutralizeCsvFormula, buildCsvExportText,
    parseGoogleUrl, parseGvizText,
    fetchGoogleDatasets, prepareTables, computeStats, fmtFor };
}
