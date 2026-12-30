#!/usr/bin/env python3
"""
Finance dashboard that auto-reads database headers (schema).

Nothing about the tables/columns is hardcoded in the dashboard:
on EVERY request the server re-introspects the database
(SQLite: sqlite_schema + PRAGMA table_info), and the frontend
builds the table headers, KPI cards and charts from whatever
columns it finds. Add/rename a column in the DB -> refresh ->
the dashboard shows it automatically.

Run:
    python3 app.py                                   # uses data/finance.db (sample auto-created)
    FINANCE_DB_PATH=/path/to/your.db python3 app.py  # use your own database
    python3 app.py --port 8000

No third-party packages required (Python >= 3.9 stdlib only).
"""

import argparse
import json
import os
import re
import sqlite3
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

ROOT = Path(__file__).resolve().parent
STATIC_DIR = ROOT / "static"
DB_PATH = Path(os.environ.get("FINANCE_DB_PATH", ROOT / "data" / "finance.db")).expanduser()

NUMERIC_HINTS = ("INT", "REAL", "FLOA", "DOUB", "DEC", "NUMERIC", "MONEY")
DATE_HINTS = ("DATE", "TIME")


# --------------------------------------------------------------------------
# Sample database (only created when the DB file does not exist yet)
# --------------------------------------------------------------------------
def ensure_sample_db(db_path: Path) -> None:
    if db_path.exists():
        return
    db_path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(db_path)
    try:
        conn.executescript(
            """
            CREATE TABLE accounts (
                id       INTEGER PRIMARY KEY,
                name     TEXT    NOT NULL,
                type     TEXT    NOT NULL,
                balance  REAL    NOT NULL DEFAULT 0,
                currency TEXT    NOT NULL DEFAULT 'MYR'
            );

            CREATE TABLE transactions (
                id          INTEGER PRIMARY KEY,
                date        TEXT    NOT NULL,
                category    TEXT    NOT NULL,
                description TEXT    NOT NULL,
                account     TEXT    NOT NULL,
                type        TEXT    NOT NULL,          -- income | expense
                amount      REAL    NOT NULL,
                notes       TEXT
            );

            CREATE TABLE budgets (
                id            INTEGER PRIMARY KEY,
                month         TEXT    NOT NULL,
                category      TEXT    NOT NULL,
                budget_amount REAL    NOT NULL,
                spent_amount  REAL    NOT NULL DEFAULT 0
            );
            """
        )
        conn.executemany(
            "INSERT INTO accounts (id, name, type, balance, currency) VALUES (?,?,?,?,?)",
            [
                (1, "Maybank Savings", "Bank", 12480.55, "MYR"),
                (2, "CIMB Current", "Bank", 3260.00, "MYR"),
                (3, "Touch 'n Go eWallet", "E-Wallet", 184.30, "MYR"),
                (4, "ASB", "Investment", 25100.00, "MYR"),
            ],
        )
        tx = [
            ("2026-11-01", "Salary", "Monthly salary", "Maybank Savings", "income", 5500.00, "November payroll"),
            ("2026-11-02", "Rent", "House rent - Puchong", "Maybank Savings", "expense", 1200.00, ""),
            ("2026-11-02", "Utilities", "TNB electric bill", "CIMB Current", "expense", 148.20, ""),
            ("2026-11-03", "Groceries", "Jaya Grocer", "Maybank Savings", "expense", 236.45, "Weekly groceries"),
            ("2026-11-04", "Transport", "Grab ride", "Touch 'n Go eWallet", "expense", 28.50, ""),
            ("2026-11-05", "Food", "GrabFood - lunch", "Touch 'n Go eWallet", "expense", 19.90, ""),
            ("2026-11-06", "Utilities", "Water bill (Air Selangor)", "CIMB Current", "expense", 42.10, ""),
            ("2026-11-08", "Groceries", "99 Speedmart", "Maybank Savings", "expense", 67.35, ""),
            ("2026-11-10", "Internet", "Maxis fibre", "Maybank Savings", "expense", 129.00, ""),
            ("2026-11-12", "Transport", "Petrol - Petronas", "CIMB Current", "expense", 80.00, "Full tank top-up"),
            ("2026-11-15", "Freelance", "Freelance project payment", "Maybank Savings", "income", 800.00, "Logo design"),
            ("2026-11-16", "Food", "Family dinner - IOI Mall Puchong", "Maybank Savings", "expense", 145.00, ""),
            ("2026-11-18", "Shopping", "Shopee order", "Touch 'n Go eWallet", "expense", 89.99, ""),
            ("2026-11-20", "Savings", "Transfer to ASB", "ASB", "expense", 500.00, "Monthly savings"),
            ("2026-11-22", "Health", "Pharmacy - Watsons", "Maybank Savings", "expense", 54.60, ""),
            ("2026-11-25", "Utilities", "Mobile top-up", "Touch 'n Go eWallet", "expense", 30.00, ""),
        ]
        conn.executemany(
            "INSERT INTO transactions (date, category, description, account, type, amount, notes)"
            " VALUES (?,?,?,?,?,?,?)",
            tx,
        )
        conn.executemany(
            "INSERT INTO budgets (month, category, budget_amount, spent_amount) VALUES (?,?,?,?)",
            [
                ("2026-11", "Rent", 1200, 1200),
                ("2026-11", "Utilities", 350, 220.30),
                ("2026-11", "Groceries", 800, 303.80),
                ("2026-11", "Food", 400, 164.90),
                ("2026-11", "Transport", 300, 108.50),
            ],
        )
        conn.commit()
    finally:
        conn.close()


# --------------------------------------------------------------------------
# Auto schema discovery — this is the core of the request
# --------------------------------------------------------------------------
def qident(name: str) -> str:
    """Quote a SQLite identifier safely."""
    return '"' + str(name).replace('"', '""') + '"'


def connect() -> sqlite3.Connection:
    conn = sqlite3.connect(str(DB_PATH))
    conn.row_factory = sqlite3.Row
    return conn


def discover_schema(conn: sqlite3.Connection) -> list[dict]:
    """Read every table and every column header straight from the database."""
    tables = [
        r["name"]
        for r in conn.execute(
            "SELECT name FROM sqlite_schema WHERE type = 'table' "
            "AND name NOT LIKE 'sqlite_%' ORDER BY name"
        ).fetchall()
    ]
    result = []
    for table in tables:
        columns = []
        for r in conn.execute(f"PRAGMA table_info({qident(table)})").fetchall():
            columns.append(
                {
                    "name": r["name"],          # <- the header
                    "type": r["type"] or "",
                    "notnull": bool(r["notnull"]),
                    "default": r["dflt_value"],
                    "pk": bool(r["pk"]),
                }
            )
        row_count = conn.execute(f"SELECT COUNT(*) AS c FROM {qident(table)}").fetchone()["c"]
        result.append({"name": table, "row_count": row_count, "columns": columns})
    return result


def _valid_table(conn: sqlite3.Connection, table: str) -> bool:
    return conn.execute(
        "SELECT 1 FROM sqlite_schema WHERE type='table' AND name=?", (table,)
    ).fetchone() is not None


_DATE_RE = re.compile(r"^\d{4}[-/]\d{1,2}([-/]\d{1,2})?$")
_MONEY_WORDS = ("amount", "balance", "price", "cost", "salary", "budget",
                "spent", "total", "revenue", "income", "value", "fee", "charge")


def _numeric_score(info: dict) -> int:
    """Prefer meaningful measure columns (amount/balance…) over id/PK columns."""
    score = 0
    name = info["name"].lower()
    declared = (info["type"] or "").upper()
    if info.get("pk"):
        score -= 100
    if name == "id" or name.endswith("_id"):
        score -= 50
    if any(h in declared for h in ("REAL", "FLOA", "DOUB", "DEC")):
        score += 20
    elif "INT" in declared:
        score += 5
    if any(w in name for w in _MONEY_WORDS):
        score += 40
    if info.get("distinct_count", 0) > 10:
        score += 5
    return score


def _classify(declared_type: str, values: list) -> str:
    """numeric | date | text — from declared type, verified against real values."""
    t = (declared_type or "").upper()
    sample = [v for v in values if v is not None][:200]
    if not sample:
        return "numeric" if any(h in t for h in NUMERIC_HINTS) else "text"
    if all(isinstance(v, (int, float)) and not isinstance(v, bool) for v in sample):
        return "numeric"
    if all(_DATE_RE.match(str(v).strip()) for v in sample):
        return "date"
    try:
        [float(str(v).replace(",", "")) for v in sample]
        return "numeric"
    except (ValueError, TypeError):
        pass
    if any(h in t for h in DATE_HINTS):
        return "date"
    return "text"


def table_stats(conn: sqlite3.Connection, table: str, columns: list[dict]) -> dict:
    """Auto statistics per header: count/min/max/sum/avg for numbers,
    top values for text, plus a ready-to-chart time series."""
    out_columns = []

    total = conn.execute(f"SELECT COUNT(*) AS c FROM {qident(table)}").fetchone()["c"]

    for col in columns:
        name = col["name"]
        ident = qident(name)
        sample = [r[0] for r in conn.execute(
            f"SELECT {ident} FROM {qident(table)} WHERE {ident} IS NOT NULL LIMIT 200"
        ).fetchall()]
        kind = _classify(col["type"], sample)

        row = conn.execute(
            f"SELECT COUNT({ident}) AS n, COUNT(DISTINCT {ident}) AS d,"
            f"       MIN({ident}) AS mn, MAX({ident}) AS mx FROM {qident(table)}"
        ).fetchone()

        info = {
            **col,
            "kind": kind,
            "count": row["n"],
            "null_count": total - row["n"],
            "distinct_count": row["d"],
            "min": row["mn"],
            "max": row["mx"],
        }
        if kind == "numeric" and row["n"]:
            agg = conn.execute(
                f"SELECT SUM(CAST({ident} AS REAL)) AS s, AVG(CAST({ident} AS REAL)) AS a"
                f" FROM {qident(table)}"
            ).fetchone()
            info["sum"] = agg["s"]
            info["avg"] = agg["a"]
        if kind in ("text", "date"):
            info["top_values"] = [
                {"value": str(r["v"]), "count": r["c"]}
                for r in conn.execute(
                    f"SELECT {ident} AS v, COUNT(*) AS c FROM {qident(table)}"
                    f" WHERE {ident} IS NOT NULL GROUP BY {ident} ORDER BY c DESC LIMIT 8"
                ).fetchall()
            ]
        out_columns.append(info)

    # Pick the most meaningful numeric/date headers for charting
    numeric_cols = [c for c in out_columns if c["kind"] == "numeric" and c["count"] > 0]
    numeric_col = max(numeric_cols, key=_numeric_score)["name"] if numeric_cols else None
    date_cols = [c for c in out_columns if c["kind"] == "date"]
    date_col = date_cols[0]["name"] if date_cols else None

    series = []
    if date_col and numeric_col:
        series = [
            {"label": str(r["label"]), "value": r["value"] or 0}
            for r in conn.execute(
                f"SELECT {qident(date_col)} AS label,"
                f"       SUM(CAST({qident(numeric_col)} AS REAL)) AS value"
                f" FROM {qident(table)} GROUP BY {qident(date_col)}"
                f" ORDER BY {qident(date_col)}"
            ).fetchall()
        ]

    return {
        "table": table,
        "row_count": total,
        "columns": out_columns,
        "numeric_column": numeric_col,
        "date_column": date_col,
        "series": series,
    }


def table_rows(conn, table, columns, limit=100, offset=0, query=""):
    headers = [c["name"] for c in columns]
    where, params = "", []
    if query:
        clauses = [f"CAST({qident(h)} AS TEXT) LIKE ?" for h in headers]
        where = " WHERE " + " OR ".join(clauses)
        params = [f"%{query}%"] * len(headers)
    total = conn.execute(
        f"SELECT COUNT(*) AS c FROM {qident(table)}{where}", params
    ).fetchone()["c"]
    rows = conn.execute(
        f"SELECT * FROM {qident(table)}{where} ORDER BY rowid LIMIT ? OFFSET ?",
        [*params, max(0, limit), max(0, offset)],
    ).fetchall()
    return {
        "table": table,
        "headers": headers,  # <- straight from the DB, used to build <thead>
        "rows": [[r[h] for h in headers] for r in rows],
        "total": total,
        "limit": limit,
        "offset": offset,
    }


# --------------------------------------------------------------------------
# HTTP server
# --------------------------------------------------------------------------
CONTENT_TYPES = {".html": "text/html; charset=utf-8", ".css": "text/css",
                 ".js": "text/javascript; charset=utf-8"}


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):  # keep console quiet
        pass

    def _send(self, code, body, ctype="application/json"):
        data = body if isinstance(body, bytes) else json.dumps(body, default=str).encode()
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        parsed = urlparse(self.path)
        path = parsed.path.rstrip("/") or "/"
        qs = parse_qs(parsed.query)

        try:
            if path == "/api/health":
                return self._send(200, {"ok": True, "database": str(DB_PATH)})
            if path == "/api/schema":
                with connect() as conn:
                    schema = discover_schema(conn)
                return self._send(200, {"database": DB_PATH.name, "tables": schema})
            if path in ("/api/table", "/api/stats"):
                table = (qs.get("name") or [""])[0]
                with connect() as conn:
                    if not table or not _valid_table(conn, table):
                        return self._send(404, {"error": f"Unknown table: {table!r}"})
                    schema = {t["name"]: t for t in discover_schema(conn)}
                    columns = schema[table]["columns"]
                    if path == "/api/stats":
                        return self._send(200, table_stats(conn, table, columns))
                    return self._send(200, table_rows(
                        conn, table, columns,
                        limit=int((qs.get("limit") or ["100"])[0]),
                        offset=int((qs.get("offset") or ["0"])[0]),
                        query=(qs.get("q") or [""])[0],
                    ))
        except (sqlite3.Error, ValueError) as exc:
            return self._send(500, {"error": str(exc)})

        # Static files (dashboard frontend)
        rel = "index.html" if path == "/" else path.lstrip("/")
        file = (STATIC_DIR / rel).resolve()
        if file.is_file() and STATIC_DIR.resolve() in file.parents:
            return self._send(200, file.read_bytes(), CONTENT_TYPES.get(file.suffix, "application/octet-stream"))
        return self._send(404, {"error": "Not found"})


def main():
    ap = argparse.ArgumentParser(description="Auto-schema finance dashboard")
    ap.add_argument("--port", type=int, default=int(os.environ.get("PORT", "8000")))
    ap.add_argument("--host", default="0.0.0.0")
    args = ap.parse_args()

    ensure_sample_db(DB_PATH)
    with connect() as conn:
        schema = discover_schema(conn)
    print(f"Database : {DB_PATH}")
    for t in schema:
        headers = ", ".join(c["name"] for c in t["columns"])
        print(f"  table {t['name']!r} ({t['row_count']} rows) headers: {headers}")
    print(f"Dashboard: http://{args.host}:{args.port}/  (Ctrl+C to stop)")
    ThreadingHTTPServer((args.host, args.port), Handler).serve_forever()


if __name__ == "__main__":
    main()
