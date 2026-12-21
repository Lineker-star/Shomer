@echo off
rem Starts the Shomer converter and appends its output to converter.log (next to this file's package).
cd /d "%~dp0.."
if not exist logs mkdir logs
node --experimental-strip-types --no-warnings src/runner.ts >> logs\converter.log 2>&1
