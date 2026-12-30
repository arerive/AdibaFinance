# Finance Dashboard — auto-reads database headers

**Yes, it's possible — this repo now does exactly that.** The dashboard
contains **zero hardcoded table or column names**. On every request the
server re-introspects the database, and the frontend builds the table
headers, KPI cards, schema panel and charts from whatever it finds.

So if your database has a header like `amount`, `merchant_code` or
`due_date`, the dashboard shows it automatically — and if you
`ALTER TABLE ... ADD COLUMN` a new header, it appears on the next
refresh (auto-refresh is on by default) with **no code change**.

## How it works

```
Database ──(PRAGMA table_info / sqlite_schema)──▶ GET /api/schema
                                                      │  tables + column headers, types, PK
                                                      ▼
                                          frontend generates:
                                          • table selector (one tab per table)
                                          • <thead> headers   • KPI cards (Σ / Ø per numeric header)
                                          • schema panel     • charts (category bars, trend line)
```

Each header is classified at runtime as `numeric`, `date` or `text`
(declared type verified against real values), which drives the stats:
sum/avg/min/max for numbers, top values for text, a time series when a
date + numeric pair exists.

## Run it

No packages to install — Python 3.9+ standard library only.

```bash
python3 app.py            # creates data/finance.db with sample data on first run
# open http://localhost:8000
```

### Use your own database

```bash
FINANCE_DB_PATH=/path/to/your.db python3 app.py
# or: python3 app.py --port 8000
```

Any SQLite file works — the dashboard adapts to whatever tables and
headers are inside it. (For PostgreSQL/MySQL, the same introspection
pattern applies via `information_schema.columns`; not wired up here —
tell me if you need it.)

### Import a CSV (first row becomes the headers)

```bash
python3 scripts/import_csv.py expenses.csv
```

### Try the auto-read yourself

```bash
sqlite3 data/finance.db "ALTER TABLE transactions ADD COLUMN merchant_code TEXT;"
# refresh the dashboard → the new header, KPI/schema panel and data column
# appear on their own. Remove it with:
sqlite3 data/finance.db "ALTER TABLE transactions DROP COLUMN merchant_code;"
```

## API

| Endpoint | Returns |
|---|---|
| `GET /api/schema` | Every table + its headers (`name`, `type`, PK, not-null) and row count |
| `GET /api/stats?name=transactions` | Per-header stats (sum/avg/min/max, distinct, nulls, top values, time series) |
| `GET /api/table?name=transactions&limit=100&q=…` | Rows with `headers` taken straight from the DB |
| `GET /api/health` | Server + database status |

## Layout

- `app.py` — server, schema auto-discovery, per-header stats, sample DB seed
- `static/` — dashboard frontend (`index.html`, `app.js`, `style.css`)
- `scripts/import_csv.py` — CSV → SQLite table (headers from CSV first row)
- `data/finance.db` — generated on first run, gitignored

## Verified

`GET /api/schema` returns the sample tables' headers, and adding a
column with `ALTER TABLE` makes it appear in `/api/schema`,
`/api/stats` and the dashboard table header with no code change
(see the test output in the pull-request/terminal history).
