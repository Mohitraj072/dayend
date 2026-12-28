@echo off
cd /d "%~dp0"
echo Installing backend...
if not exist backend\.venv python -m venv backend\.venv
if errorlevel 1 goto failed
backend\.venv\Scripts\python.exe -m pip install --quiet --disable-pip-version-check -r backend\requirements.txt
if errorlevel 1 goto failed
echo Installing frontend...
pushd frontend
call npm install --no-fund --no-audit
if errorlevel 1 (popd & goto failed)
popd
backend\.venv\Scripts\python.exe setup_keys.py
pause
exit /b
:failed
echo.
echo Something went wrong above. Send Claude a screenshot.
pause
exit /b 1
