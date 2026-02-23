@echo off
title IBMS Build
cd /d "%~dp0"

REM IMPORTANT: Rebuild after ANY code changes - dist/ contains a snapshot, not live source.
REM If you see "Cannot create symbolic link" error: run build.bat (it requests Admin).
REM Alternative: Settings > Update & Security > For developers > Enable Developer Mode

REM Close IBMS/Electron if running - fixes "file locked" build error
echo Closing IBMS app if running...
taskkill /F /IM electron.exe 2>nul
taskkill /F /IM IBMS.exe 2>nul
timeout /t 2 /nobreak >nul

REM Try to find Node.js if not in PATH
where npm >nul 2>&1
if %ERRORLEVEL% NEQ 0 (
  echo Node.js not in PATH. Searching...
  if exist "%ProgramFiles%\nodejs\npm.cmd" (
    set "PATH=%ProgramFiles%\nodejs;%PATH%"
    echo Found: %ProgramFiles%\nodejs
  ) else if exist "%LOCALAPPDATA%\Programs\nodejs\npm.cmd" (
    set "PATH=%LOCALAPPDATA%\Programs\nodejs;%PATH%"
    echo Found: %LOCALAPPDATA%\Programs\nodejs
  ) else (
    echo.
    echo Node.js NOT FOUND. Install from https://nodejs.org
    echo Check "Add to PATH" during install.
    goto end
  )
)

echo.
echo Building IBMS (Portable + Installer)...
echo.
set ELECTRON_BUILDER_ALLOW_UNRESOLVED_DEPENDENCIES=true
call npm run build:all
if %ERRORLEVEL% EQU 0 (
  echo.
  echo ===== BUILD SUCCESSFUL =====
  echo Portable: dist\IBMS-1.0.0-Portable.exe  (copy and run anywhere)
  echo Installer: dist\IBMS-Setup-1.0.0.exe  (install on another PC)
  dir dist\IBMS*.exe 2>nul
) else (
  echo.
  echo ===== BUILD FAILED =====
)

:end
echo.
echo Press any key to close this window...
pause >nul
