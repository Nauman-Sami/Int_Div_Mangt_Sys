@echo off
REM Double-click this file to start the Intelligence Division MMS server on Windows.
REM Keep the window that opens OPEN while you use the portal.
REM Close it (or press Ctrl+C) to stop the server.

cd /d "%~dp0"

echo ----------------------------------------------
echo   Starting Intelligence Division MMS server...
echo   When you see the address below, open it in your browser.
echo   Keep THIS window open while using the portal.
echo ----------------------------------------------
echo.

call npm start

echo.
echo The server has stopped. Press any key to close this window.
pause >nul
