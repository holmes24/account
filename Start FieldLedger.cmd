@echo off
setlocal
cd /d "%~dp0"
if not exist ".venv\Scripts\python.exe" (
  echo Install Python 3.12, create .venv and install requirements.txt as described in README.md.
  pause
  exit /b 1
)
echo FieldLedger is available at http://127.0.0.1:8784
".venv\Scripts\python.exe" -m uvicorn server:app --host 127.0.0.1 --port 8784

