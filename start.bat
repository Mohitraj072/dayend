@echo off
cd /d "%~dp0"
if not exist backend\.env (
  echo Run setup.bat first.
  pause
  exit /b 1
)
rem Stop any DayEnd copy that is still running from last time. Other programs are not touched.
powershell -NoProfile -Command "Get-CimInstance Win32_Process | Where-Object { $_.Name -in 'node.exe','python.exe' -and ($_.ExecutablePath + ' ' + $_.CommandLine) -like '*%~dp0*' } | ForEach-Object { taskkill /PID $_.ProcessId /T /F 2>&1 | Out-Null }"
start "DayEnd backend" /d "%~dp0backend" cmd /k .venv\Scripts\python.exe run.py
start "DayEnd frontend" /d "%~dp0frontend" cmd /k npm run dev -- --open
