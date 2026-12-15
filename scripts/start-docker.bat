@echo off
setlocal
cd /d "%~dp0.."

docker --version >nul 2>&1
if errorlevel 1 (
  echo Docker is not installed or not available in PATH.
  exit /b 1
)
docker info >nul 2>&1
if errorlevel 1 (
  echo Docker is installed but not running. Start Docker Desktop and run this again.
  exit /b 1
)

echo Starting Intelligent Student 360: database, API and web app...
docker compose up -d --build
if errorlevel 1 exit /b 1

echo.
echo Intelligent Student 360 is available at http://localhost:8080
echo Data is stored in the "department360-mongo-data" Docker volume and survives restarts.
echo On the first start the sample data workbook is loaded automatically.
echo Create the first HOD account on the sign-in page.
endlocal
