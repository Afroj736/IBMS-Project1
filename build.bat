@echo off
REM IBMS Build - requires Admin for winCodeSign extraction (symbolic links)
net session >nul 2>&1
if %errorLevel% neq 0 (
    echo IBMS Build needs Administrator rights to extract build tools.
    echo Requesting elevation...
    powershell -Command "Start-Process '%~f0' -Verb RunAs"
    exit /b
)
start "IBMS Build" cmd /k "pushd %~dp0 & build_inner.bat"
