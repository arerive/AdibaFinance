#!/bin/sh
# Finance Database System - 1-click launcher (Mac/Linux)
# Starts the localhost server in the background (hidden), then opens your browser.
cd "$(dirname "$0")" || exit 1

if ! curl -s -o /dev/null http://127.0.0.1:8000/api/procurement 2>/dev/null; then
    nohup python3 server.py >/dev/null 2>&1 &
    sleep 1
fi

if command -v open >/dev/null 2>&1; then
    open http://localhost:8000/
elif command -v xdg-open >/dev/null 2>&1; then
    xdg-open http://localhost:8000/
else
    echo "Open http://localhost:8000/ in your browser"
fi
