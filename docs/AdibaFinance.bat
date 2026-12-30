@echo off
rem Finance Database System - 1-click launcher (Windows)
rem - Python 3 already installed: starts the server hidden, opens browser, closes.
rem - New PC without Python: installs Python 3 automatically (one time),
rem   then starts the server and opens the browser.
cd /d "%~dp0"
title Finance Database System

py -3 --version >nul 2>&1
if not errorlevel 1 goto run

echo Python 3 not found on this PC - installing automatically (one time only, please wait)...
where winget >nul 2>&1
if not errorlevel 1 (
    winget install --exact --id Python.Python.3.12 --silent --accept-package-agreements --accept-source-agreements
    py -3 --version >nul 2>&1
    if not errorlevel 1 goto run
)
echo Downloading Python 3 from python.org (fallback)...
powershell -NoProfile -Command "Invoke-WebRequest -Uri 'https://www.python.org/ftp/python/3.12.7/python-3.12.7-amd64.exe' -OutFile '%TEMP%\python-3.12.7-amd64.exe'"
if exist "%TEMP%\python-3.12.7-amd64.exe" "%TEMP%\python-3.12.7-amd64.exe" /quiet InstallAllUsers=0 PrependPath=1
py -3 --version >nul 2>&1
if errorlevel 1 goto failed
echo Python 3 installed.

:run
py -3 --version >nul 2>&1
if errorlevel 1 goto runpythonw
start "" /min pyw -3 server.py
goto open
:runpythonw
start "" /min pythonw server.py
:open
timeout /t 2 /nobreak >nul
start http://localhost:8000/
exit

:failed
echo.
echo Automatic install failed. Please install Python 3 manually from https://www.python.org/downloads/
echo (tick "Add python.exe to PATH" during install), then double-click AdibaFinance.bat again.
pause
