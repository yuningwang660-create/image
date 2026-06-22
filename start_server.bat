@echo off
setlocal
set PYTHON_EXE=C:\Users\wangy\.cache\codex-runtimes\codex-primary-runtime\dependencies\python\python.exe
cd /d C:\Users\wangy\Documents\number image
echo Starting local server on http://127.0.0.1:8000
start "pig-locator" cmd /k ""%PYTHON_EXE%" app.py"
