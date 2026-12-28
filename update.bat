@echo off
cd /d "%~dp0"
if not exist backend\.env (
  echo Run setup.bat first.
  pause
  exit /b 1
)
echo Updating packages...
backend\.venv\Scripts\python.exe -m pip install --quiet --disable-pip-version-check -r backend\requirements.txt
if errorlevel 1 goto failed
pushd frontend
call npm install --no-fund --no-audit
if errorlevel 1 (popd & goto failed)
popd
echo Updating database...
backend\.venv\Scripts\python.exe database\migrate.py
if errorlevel 1 goto failed
echo.
echo ALL GOOD. Now run start.bat
pause
exit /b
:failed
echo.
echo Something went wrong above. Send Claude a screenshot.
pause
exit /b 1
