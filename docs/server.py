#!/usr/bin/env python3
"""Localhost server for the Finance Database System (the site in docs/).

Serves the static dashboard, transactions and suppliers pages, and
exposes a tiny JSON API so edits persist to data/procurement.json
(on YOUR computer only):

    GET  /                      -> index.html
    GET  /api/procurement       -> list of records (JSON array)
    POST /api/procurement       -> replace all records (JSON array body)

Run:  python server.py        (from this docs folder)
Then open http://localhost:8000/
Set PORT to change the port. Binds 127.0.0.1 by default (this PC only);
set HOST=0.0.0.0 to also reach it from your local network.
Python 3 standard library only — nothing to install.
"""

import json
import os
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse

ROOT = os.path.dirname(os.path.abspath(__file__))
DATA_DIR = os.path.join(ROOT, "data")
DATA_FILE = os.path.join(DATA_DIR, "procurement.json")
HOST = os.environ.get("HOST", "127.0.0.1")
PORT = int(os.environ.get("PORT", "8000"))
MAX_BODY_BYTES = 10 * 1024 * 1024

_CONTENT_TYPES = {
    ".html": "text/html; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".csv": "text/csv; charset=utf-8",
    ".svg": "image/svg+xml",
}


def read_data():
    try:
        with open(DATA_FILE, "r", encoding="utf-8") as f:
            return json.load(f)
    except (FileNotFoundError, json.JSONDecodeError):
        return []


def write_data(records):
    os.makedirs(DATA_DIR, exist_ok=True)
    with open(DATA_FILE, "w", encoding="utf-8") as f:
        json.dump(records, f, indent=2, ensure_ascii=False)


class Handler(BaseHTTPRequestHandler):
    def _send_json(self, payload, status=200):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _send_file(self, path):
        try:
            with open(path, "rb") as f:
                body = f.read()
        except FileNotFoundError:
            self.send_error(404, "Not Found")
            return
        ext = os.path.splitext(path)[1].lower()
        ctype = _CONTENT_TYPES.get(ext, "application/octet-stream")
        self.send_response(200)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        parsed = urlparse(self.path)
        if parsed.path == "/api/procurement":
            self._send_json(read_data())
            return
        if parsed.path in ("/", "/index.html"):
            self._send_file(os.path.join(ROOT, "index.html"))
            return
        # Serve other static files (transactions/suppliers pages,
        # the example CSV, /data/procurement.json) safely.
        candidate = os.path.normpath(os.path.join(ROOT, parsed.path.lstrip("/")))
        if candidate.startswith(ROOT) and os.path.isfile(candidate):
            self._send_file(candidate)
            return
        self.send_error(404, "Not Found")

    def do_POST(self):
        parsed = urlparse(self.path)
        if parsed.path == "/api/procurement":
            length = int(self.headers.get("Content-Length", 0) or 0)
            if length > MAX_BODY_BYTES:
                self._send_json({"error": "Body too large (max 10 MB)"}, status=413)
                return
            raw = self.rfile.read(length) if length else b"[]"
            try:
                records = json.loads(raw.decode("utf-8"))
            except json.JSONDecodeError:
                self._send_json({"error": "Invalid JSON body"}, status=400)
                return
            if not isinstance(records, list):
                self._send_json({"error": "Expected a JSON array"}, status=400)
                return
            write_data(records)
            self._send_json({"ok": True, "count": len(records)})
            return
        self.send_error(404, "Not Found")

    def log_message(self, fmt, *args):
        print("[server] " + (fmt % args))


def main():
    os.makedirs(DATA_DIR, exist_ok=True)
    if not os.path.exists(DATA_FILE):
        write_data([])
    server = ThreadingHTTPServer((HOST, PORT), Handler)
    print(f"[server] Finance Database System live at http://localhost:{PORT}/  (Ctrl+C to stop)")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        server.shutdown()


if __name__ == "__main__":
    main()
