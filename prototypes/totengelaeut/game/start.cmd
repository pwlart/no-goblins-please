@echo off
rem Starts the game: a small local server and the browser. Close this window to stop it.
setlocal
cd /d "%~dp0"
title Totengelaeut
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is missing. The game needs it for its small local server.
  echo Node.js fehlt. Das Spiel braucht es fuer seinen kleinen lokalen Server.
  echo https://nodejs.org
  pause
  exit /b 1
)
if not exist "dist\game.js" (
  echo dist\game.js is missing. Run "npm install" and "npm run build" in this folder first.
  echo dist\game.js fehlt. Zuerst in diesem Ordner "npm install" und "npm run build" ausfuehren.
  pause
  exit /b 1
)
set PORT=8123
if not "%~1"=="" set PORT=%~1
echo Close this window to stop the game. / Fenster schliessen beendet das Spiel.
node serve.mjs %PORT% --open
echo.
pause
