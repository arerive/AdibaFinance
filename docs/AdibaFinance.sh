#!/bin/sh
# Finance Database System - 1-click launcher (Mac/Linux)
# Starts the localhost server in the background (hidden), then opens your browser.
# On a new PC without Python 3: macOS gets Apple's installer prompt
# automatically; Linux prints the one install command.
cd "$(dirname "$0")" || exit 1

if ! command -v python3 >/dev/null 2>&1; then
    echo "Python 3 not found on this PC."
    if [ "$(uname)" = "Darwin" ]; then
        echo "Starting Apple's Python installer - finish the prompt, then run ./AdibaFinance.sh again."
        xcode-select --install
    else
        echo "Install it with: sudo apt-get install python3   (or your distro's equivalent)"
        echo "Then run ./AdibaFinance.sh again."
    fi
    exit 1
fi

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
