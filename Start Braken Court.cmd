@echo off
cd /d "%~dp0"
if not exist node_modules\.bin\vite.cmd (
  call npm ci || (pause & exit /b 1)
)
call npm run dev -- --host 127.0.0.1 --port 4177 --open
if errorlevel 1 pause
