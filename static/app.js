"use strict";
/* The frontend hardcodes NOTHING about the data source.
   Every header, KPI card and chart below is generated from
   GET /api/schema + /api/stats responses — whether the source
   is a SQLite DB, an Excel/CSV file or a Google Sheet. */

const $ = (s) => document.querySelector(s);
let currentTable = null;
let schemaCache = [];
let searchTimer = null;
let currentSource = null;

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const fmtMoney = (v) =>
  v == null ? "—" : "RM " + Number(v).toLocaleString("en-MY", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmtNum = (v) =>
  v == null ? "—" : Number(v).toLocaleString("en-MY", { maximumFractionDigits: 2 });
const isMoneyCol = (name) => /amount|balance|price|cost|salary|budget|spent|total|revenue|income/i.test(name);
const fmtFor = (col, v) => (col.kind === "numeric" ? (isMoneyCol(col.name) ? fmtMoney(v) : fmtNum(v)) : String(v ?? "—"));

async function getJSON(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || r.statusText);
  return r.json();
}
async function postJSON(url, body = {}) {
  const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || r.statusText);
  return r.json();
}
const SOURCE_ICONS = { sqlite: "🗄️", file: "📗", google: "📊" };

function renderSource(src) {
  if (!src) return;
  currentSource = src;
  $("#sourceBadge").textContent = `${SOURCE_ICONS[src.type] || "📁"} ${src.label}`;
  const synced = src.last_synced ? ` · last synced ${new Date(src.last_synced).toLocaleString("en-MY")}` : "";
  $("#sourceDetail").textContent =
    (src.type === "google" ? `Google Sheet: ${src.detail}` : `File: ${src.detail}`) + synced;
  if (src.type === "google" && !$("#googleUrl").value) $("#googleUrl").value = src.detail || "";
}
function showSourceError(msg) {
  const el = $("#sourceError");
  el.textContent = "⚠️ " + msg;
  el.hidden = false;
}
function clearSourceError() { $("#sourceError").hidden = true; }

/* ---------------- load everything from the DB schema ---------------- */
async function loadAll() {
  const schema = await getJSON("/api/schema");
  schemaCache = schema.tables;
  clearSourceError();
  renderSource(schema.source);
  const totalCols = schema.tables.reduce((n, t) => n + t.columns.length, 0);
  const srcLabel = schema.source ? `${schema.source.label}: ${schema.source.detail}` : schema.database;
  $("#dbInfo").textContent = `${srcLabel} · ${schema.tables.length} tables/sheets · ${totalCols} headers auto-detected`;

  if (!schema.tables.length) {
    $("#tableTabs").innerHTML = '<p class="empty">No tables/sheets found in this source yet — connect a Google Sheet or upload an Excel file above.</p>';
    return;
  }
  if (!schema.tables.some((t) => t.name === currentTable)) currentTable = schema.tables[0].name;

  // Table/sheet selector — built from discovered tables
  $("#tableTabs").innerHTML = schema.tables
    .map((t) => `<button class="tab ${t.name === currentTable ? "active" : ""}" data-table="${esc(t.name)}">${esc(t.name)}<small>${t.row_count} rows · ${t.columns.length} headers</small></button>`)
    .join("");
  document.querySelectorAll(".tab").forEach((b) => b.addEventListener("click", () => { currentTable = b.dataset.table; loadAll(); }));

  const [stats, data] = await Promise.all([
    getJSON(`/api/stats?name=${encodeURIComponent(currentTable)}`),
    getJSON(`/api/table?name=${encodeURIComponent(currentTable)}&limit=100&q=${encodeURIComponent($("#search").value)}`),
  ]);
  renderKpis(stats);
  renderSchema(stats);
  renderCharts(stats);
  renderDataTable(stats, data);
  $("#lastUpdated").textContent = "Updated " + new Date().toLocaleTimeString("en-MY");
}

/* ---------------- KPI cards: one pair per numeric header ---------------- */
function renderKpis(stats) {
  // KPI for every numeric header, except surrogate PK/id columns
  let numeric = stats.columns.filter((c) => c.kind === "numeric" && c.count > 0 && !c.pk && !/(^id$|_id$)/i.test(c.name));
  if (!numeric.length) numeric = stats.columns.filter((c) => c.kind === "numeric" && c.count > 0);
  const cards = numeric.flatMap((c) => [
    `<div class="kpi"><div class="label">Σ Total · ${esc(c.name)}</div><div class="value">${esc(fmtFor(c, c.sum))}</div><div class="sub">min ${esc(fmtFor(c, c.min))} · max ${esc(fmtFor(c, c.max))}</div></div>`,
    `<div class="kpi"><div class="label">Ø Average · ${esc(c.name)}</div><div class="value">${esc(fmtFor(c, c.avg))}</div><div class="sub">${c.count} values · ${c.distinct_count} distinct</div></div>`,
  ]);
  $("#kpiRow").innerHTML = cards.join("") ||
    `<div class="kpi"><div class="label">Rows</div><div class="value">${stats.row_count}</div><div class="sub">${esc(currentTable)}</div></div>`;
}

/* ---------------- Schema panel: the headers themselves ---------------- */
function renderSchema(stats) {
  $("#schemaTable tbody").innerHTML = stats.columns.map((c, i) => `<tr>
    <td>${i + 1}</td><td><strong>${esc(c.name)}</strong></td><td>${esc(c.type || "—")}</td>
    <td><span class="pill ${c.kind === "text" ? "gray" : ""}">${esc(c.kind)}</span></td>
    <td>${c.pk ? "🔑" : ""}</td><td>${c.notnull ? "yes" : ""}</td>
    <td>${c.distinct_count}</td><td>${c.null_count}</td></tr>`).join("");
}

/* ---------------- Data table: <thead> from DB headers ---------------- */
function renderDataTable(stats, data) {
  const colByName = Object.fromEntries(stats.columns.map((c) => [c.name, c]));
  // Header row is generated purely from data.headers (sent by the server from the source)
  $("#dataTable thead").innerHTML = "<tr>" + data.headers
    .map((h) => `<th class="${colByName[h]?.kind === "numeric" ? "num" : ""}">${esc(h)}</th>`).join("") + "</tr>";
  $("#dataTable tbody").innerHTML = data.rows.length ? data.rows.map((row) => "<tr>" +
    row.map((v, i) => {
      const c = colByName[data.headers[i]];
      return `<td class="${c?.kind === "numeric" ? "num" : ""}">${esc(c ? fmtFor(c, v) : (v ?? ""))}</td>`;
    }).join("") + "</tr>").join("")
    : `<tr><td colspan="${data.headers.length}" class="empty">No rows${$("#search").value ? " match your search" : ""}</td></tr>`;
  $("#dataTitle").textContent = `Data · ${currentTable}`;
  $("#rowInfo").textContent = `Showing ${data.rows.length} of ${data.total} rows · ${data.headers.length} headers`;
}

/* ---------------- Charts: type detected from the schema ---------------- */
function renderCharts(stats) {
  // Bar chart 1: first text column with few distinct values (e.g. category)
  const cat = stats.columns.find((c) => c.kind === "text" && c.top_values?.length);
  const barTitle = $("#barChartTitle"), barCanvas = $("#barChart");
  if (cat) {
    barTitle.textContent = `${currentTable} by ${cat.name}`;
    drawBars(barCanvas, cat.top_values.map((t) => t.value), cat.top_values.map((t) => t.count));
  } else { barTitle.textContent = "Breakdown by category"; drawEmpty(barCanvas); }

  // Chart 2: prefer the time series (date + best numeric), else min/avg/max bars
  const num = stats.columns.find((c) => c.name === stats.numeric_column)
    || stats.columns.find((c) => c.kind === "numeric" && !c.pk);
  const altTitle = $("#lineChartTitle");
  if (stats.series?.length && stats.numeric_column) {
    altTitle.textContent = `${stats.numeric_column} over time (by ${stats.date_column})`;
    drawLine(barCanvas2(), stats.series.map((s) => s.label), stats.series.map((s) => s.value));
  } else if (num) {
    altTitle.textContent = `${num.name}: min / avg / max`;
    drawBars(barCanvas2(), topValues(stats, num), null, true);
  } else { altTitle.textContent = "Trend over time"; drawEmpty(barCanvas2()); }

  $("#chartHint").textContent = `Auto-detected: category=${cat?.name || "—"} · numeric=${num?.name || "—"} · date=${stats.date_column || "—"}`;
}
const barCanvas2 = () => $("#lineChart");
function topValues(stats, col) {
  // reuse distinct/min/max info: show top by count needs a query the API doesn't
  // do for numerics, so fall back to min→avg→max style bars
  return [ ["min", col.min], ["avg", col.avg], ["max", col.max] ].filter(([, v]) => v != null);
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
  const pts = asPairs ? labels : null; // when asPairs, labels = [[k,v],...]
  const labs = pts ? pts.map((p) => p[0]) : labels;
  const vals = pts ? pts.map((p) => Number(p[1]) || 0) : values;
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

/* ---------------- events / polling ---------------- */
$("#refreshBtn").addEventListener("click", async (e) => {
  const btn = e.currentTarget, old = btn.textContent;
  btn.disabled = true; btn.textContent = "↻ Re-syncing…";
  try { await postJSON("/api/refresh"); await loadAll(); clearSourceError(); }
  catch (err) { showSourceError(err.message); }
  finally { btn.disabled = false; btn.textContent = old; }
});
$("#search").addEventListener("input", () => { clearTimeout(searchTimer); searchTimer = setTimeout(() => loadAll().catch(showError), 250); });
window.addEventListener("resize", () => loadAll().catch(() => {}));
// Auto-refresh re-reads schema (Excel file changes are picked up on the
// server; for Google Sheets use Re-sync so we don't fetch on every tick)
setInterval(() => { if ($("#autoRefresh").checked) loadAll().catch(() => {}); }, 10000);

$("#googleConnectBtn").addEventListener("click", async (e) => {
  const url = $("#googleUrl").value.trim();
  if (!url) return showSourceError("Paste your Google Sheet link first.");
  const btn = e.currentTarget, old = btn.textContent;
  btn.disabled = true; btn.textContent = "Connecting…";
  try {
    await postJSON("/api/source/google", { url });
    currentTable = null;
    await loadAll();
  } catch (err) { showSourceError(err.message); }
  finally { btn.disabled = false; btn.textContent = old; }
});
$("#googleUrl").addEventListener("keydown", (e) => { if (e.key === "Enter") $("#googleConnectBtn").click(); });

$("#fileInput").addEventListener("change", async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  $("#uploadStatus").textContent = `Uploading ${file.name}…`;
  try {
    const buf = new Uint8Array(await file.arrayBuffer());
    let binary = "";
    for (let i = 0; i < buf.length; i += 0x8000) binary += String.fromCharCode(...buf.subarray(i, i + 0x8000));
    await postJSON("/api/upload", { filename: file.name, content_base64: btoa(binary) });
    currentTable = null;
    await loadAll();
    $("#uploadStatus").textContent = `✓ ${file.name} loaded — headers auto-detected`;
  } catch (err) {
    $("#uploadStatus").textContent = "";
    showSourceError(err.message);
  }
  e.target.value = "";
});

$("#resetSampleBtn").addEventListener("click", async () => {
  try { await postJSON("/api/source/sample"); currentTable = null; $("#googleUrl").value = ""; await loadAll(); }
  catch (err) { showSourceError(err.message); }
});

function showError(err) {
  $("#dbInfo").textContent = "Error: " + err.message;
  $("#sourceBadge").textContent = "⚠️ Not connected";
  $("#sourceDetail").textContent = err.message;
  $("#tableTabs").innerHTML = `<p class="empty">⚠️ ${esc(err.message)}<br>Is the server running? (<code>python3 app.py</code>)</p>`;
}
loadAll().catch(showError);
