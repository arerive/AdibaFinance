@echo off
rem Finance Database System - stop the hidden localhost server (port 8000).
for /f "tokens=5" %%a in ('netstat -ano ^| findstr :8000 ^| findstr LISTENING') do taskkill /PID %%a /F >nul 2>&1
echo Finance Database System stopped.
timeout /t 2 /nobreak >nul
