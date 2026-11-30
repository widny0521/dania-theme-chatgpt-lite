@echo off
setlocal
set "daniaNode=%~dp0runtime\node.exe"
if exist "%daniaNode%" goto run
where node.exe >nul 2>nul
if errorlevel 1 (
  echo Node.js 20 or later is required. Install it from https://nodejs.org/ and open deploy.cmd again.
  pause
  exit /b 1
)
set "daniaNode=node.exe"
:run
"%daniaNode%" "%~dp0deploy.mjs" %*
set "deployCode=%ERRORLEVEL%"
pause
exit /b %deployCode%
