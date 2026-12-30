@echo off
rem Finance Database System - launcher (fallback if .vbs is blocked).
rem Starts the localhost server minimized, then opens the browser.
cd /d "%~dp0"
start "" /min pythonw server.py
timeout /t 2 /nobreak >nul
start http://localhost:8000/
