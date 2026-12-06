@echo off
rem Starts the game server + Vite, then opens Pebble Court in your browser.
cd /d "%~dp0"
if not exist node_modules (
  echo Installing dependencies...
  call npm install || (pause & exit /b 1)
)
start "" cmd /c "timeout /t 4 /nobreak >nul & start "" http://localhost:5173/?pebble"
call npm run dev:pebble
pause
