@echo off
cd /d "%~dp0.."
echo Starting preview server...
echo.
echo Dashboard will open at: http://localhost:3333/dashboard-preview.html
echo Press Ctrl+C to stop the server
echo.
npx --yes serve preview -p 3333 -o
