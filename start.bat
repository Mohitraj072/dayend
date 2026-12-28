@echo off
cd /d "%~dp0"
if not exist backend\.env (
  echo Run setup.bat first.
  pause
  exit /b 1
)
start "DayEnd backend" /d "%~dp0backend" cmd /k .venv\Scripts\python.exe run.py
start "DayEnd frontend" /d "%~dp0frontend" cmd /k npm run dev -- --open
