@echo off
rem Stop the Mermaid diagram editor dev server started by run.cmd.
rem Only stops the Vite process that runs from this repo's node_modules.
setlocal
cd /d "%~dp0"

powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$dir = (Get-Location).Path + '\node_modules\';" ^
  "$procs = Get-CimInstance Win32_Process -Filter \"Name='node.exe'\" | Where-Object { $_.CommandLine -and $_.CommandLine.Contains($dir) -and $_.CommandLine -match 'vite' };" ^
  "if (-not $procs) { Write-Host 'Dev server is not running.'; exit 0 }" ^
  "foreach ($p in $procs) { Write-Host ('Stopping dev server (PID ' + $p.ProcessId + ')...'); Stop-Process -Id $p.ProcessId -Force -ErrorAction SilentlyContinue }" ^
  "Write-Host 'Stopped.'"
