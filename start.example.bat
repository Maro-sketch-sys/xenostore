@echo off
cd /d "%~dp0"
set PORT=3000
set HOST=127.0.0.1
set NODE_ENV=development
set TRUST_PROXY=0
set ADMIN_EMAIL=you@example.com
set ADMIN_PASSWORD=CHANGE-THIS-to-a-strong-password-123
echo.
echo Starting Xeno Store... keep this window open.
echo Open your browser on: http://127.0.0.1:3000
echo.
node --disable-warning=ExperimentalWarning server.js
echo.
echo The server stopped. Read the message above.
pause
