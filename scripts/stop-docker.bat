@echo off
setlocal
cd /d "%~dp0.."
echo Stopping Intelligent Student 360 containers. Your data is kept in the database volume.
docker compose down
echo To also delete all stored data, run: docker compose down -v
endlocal
