#!/usr/bin/env python3
"""Import a CSV into the SQLite database.

The CSV's first row becomes the table headers automatically —
the dashboard then shows the new table/headers with no code change.

Usage:
    python3 scripts/import_csv.py my-file.csv [table_name]
    FINANCE_DB_PATH=... python3 scripts/import_csv.py my-file.csv
"""
import csv
import sqlite3
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from app import DB_PATH, ensure_sample_db, qident  # noqa: E402


def infer_type(values: list[str]) -> str:
    for v in values:
        if v == "":
            continue
        try:
            float(v.replace(",", ""))
        except ValueError:
            return "TEXT"
    return "REAL" if values else "TEXT"


def main() -> None:
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    csv_path = Path(sys.argv[1])
    ensure_sample_db(DB_PATH)

    with csv_path.open(newline="", encoding="utf-8-sig") as f:
        reader = csv.reader(f)
        headers = [h.strip() for h in next(reader)]
        rows = [r for r in reader if any(c.strip() for c in r)]

    table = sys.argv[2] if len(sys.argv) > 2 else csv_path.stem.replace("-", "_")
    col_types = [infer_type([r[i] for r in rows if i < len(r)]) for i in range(len(headers))]
    cols_sql = ", ".join(f"{qident(h)} {t}" for h, t in zip(headers, col_types))
    placeholders = ", ".join("?" * len(headers))

    conn = sqlite3.connect(DB_PATH)
    try:
        conn.execute(f"DROP TABLE IF EXISTS {qident(table)}")
        conn.execute(f"CREATE TABLE {qident(table)} ({cols_sql})")
        converted = [
            [float(c.replace(",", "")) if t == "REAL" and c != "" else (c if c != "" else None)
             for c, t in zip(r, col_types)]
            for r in rows
        ]
        conn.executemany(f"INSERT INTO {qident(table)} VALUES ({placeholders})", converted)
        conn.commit()
    finally:
        conn.close()
    print(f"Imported {len(rows)} rows into table '{table}' with headers: {', '.join(headers)}")
    print("Refresh the dashboard — the new table and headers appear automatically.")


if __name__ == "__main__":
    main()
