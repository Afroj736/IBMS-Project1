@echo off
title IBMS - Installer Build
cd /d "%~dp0"

REM Build installer for installing on another PC
REM Run as Administrator if you get "Cannot create symbolic link" error

REM Close IBMS/Electron if running
taskkill /F /IM electron.exe 2>nul
taskkill /F /IM IBMS.exe 2>nul
timeout /t 2 /nobreak >nul

where npm >nul 2>&1
if %ERRORLEVEL% NEQ 0 (
  if exist "%ProgramFiles%\nodejs\npm.cmd" set "PATH=%ProgramFiles%\nodejs;%PATH%"
  else if exist "%LOCALAPPDATA%\Programs\nodejs\npm.cmd" set "PATH=%LOCALAPPDATA%\Programs\nodejs;%PATH%"
  else (
    echo Node.js NOT FOUND. Install from https://nodejs.org
    pause
    exit /b 1
  )
)

echo.
echo Building IBMS Installer (for install on another PC)...
echo.
set ELECTRON_BUILDER_ALLOW_UNRESOLVED_DEPENDENCIES=true
call npm run build:installer
if %ERRORLEVEL% EQU 0 (
  echo.
  echo ===== INSTALLER BUILD SUCCESSFUL =====
  echo Copy this file to another PC and run to install:
  dir dist\IBMS-Setup*.exe 2>nul
) else (
  echo.
  echo ===== BUILD FAILED =====
  echo Try running build.bat as Administrator
)

echo.
pause
