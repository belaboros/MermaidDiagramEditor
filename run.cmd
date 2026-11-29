@echo off
rem Start the Mermaid diagram editor dev server (Vite).
rem Installs dependencies first if node_modules is missing.
setlocal
cd /d "%~dp0"

where npm >nul 2>nul
if errorlevel 1 (
  echo npm not found. Install Node.js from https://nodejs.org/ and try again. 1>&2
  exit /b 1
)

if not exist node_modules (
  echo Installing dependencies...
  call npm install
  if errorlevel 1 exit /b 1
)

call npm run dev -- --open %*
