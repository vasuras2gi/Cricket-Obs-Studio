@echo off
title Cricket Broadcast Studio Launcher
color 0B
cd /d "%~dp0"

echo ==================================================
echo      CRICKET BROADCAST STUDIO - 1-CLICK START
echo ==================================================
echo.

:: 1. Check Node.js
where node >nul 2>nul
if %errorlevel% neq 0 (
    color 0C
    echo [ERROR] Node.js install nahi hai!
    echo Kripya https://nodejs.org se Node.js install karein.
    pause
    exit
)

:: 2. First-time npm install
if not exist "server\node_modules" (
    echo [1/4] First-time setup: Packages install ho rahe hain...
    cd /d "%~dp0server"
    call npm install
    cd /d "%~dp0"
)

:: 3. Close running OBS & old server on port 5000 so scene updates cleanly
taskkill /IM obs64.exe /F >nul 2>nul
for /f "tokens=5" %%a in ('netstat -aon ^| findstr ":5000" ^| findstr "LISTENING"') do (
    taskkill /PID %%a /F >nul 2>nul
)

:: 4. Auto-configure OBS Scene & Crowd Audio Ducking
echo [2/4] OBS Scene aur Crowd Audio Ducking sync ho raha hai...
node setup-obs.js

:: 5. Start Broadcast Server in separate window
echo [3/4] Broadcast Server start ho raha hai...
start "Cricket Broadcast Server (DO NOT CLOSE)" /D "%~dp0server" cmd /k "node server.js"

:: Wait 3 seconds for server to boot BEFORE opening OBS & Chrome
timeout /t 3 /nobreak >nul

:: 6. Open Admin Panel & CREX in Chrome (fallback to Edge)
echo [4/4] Chrome aur OBS Studio launch ho rahe hain...
set "CHROME_EXE="
if exist "%ProgramFiles%\Google\Chrome\Application\chrome.exe" set "CHROME_EXE=%ProgramFiles%\Google\Chrome\Application\chrome.exe"
if exist "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" set "CHROME_EXE=%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe"
if exist "%LocalAppData%\Google\Chrome\Application\chrome.exe" set "CHROME_EXE=%LocalAppData%\Google\Chrome\Application\chrome.exe"

if defined CHROME_EXE (
    start "" "%CHROME_EXE%" "http://localhost:5000/admin" "https://crex.com"
) else (
    start "" msedge "http://localhost:5000/admin" "https://crex.com"
)

:: 7. Auto-launch OBS directly into Cricket Broadcast Studio collection
set "OBS_EXE="
if exist "%ProgramFiles%\obs-studio\bin\64bit\obs64.exe" set "OBS_EXE=%ProgramFiles%\obs-studio\bin\64bit\obs64.exe"
if exist "%ProgramFiles(x86)%\obs-studio\bin\64bit\obs64.exe" set "OBS_EXE=%ProgramFiles(x86)%\obs-studio\bin\64bit\obs64.exe"

if defined OBS_EXE (
    start "" /D "%ProgramFiles%\obs-studio\bin\64bit" "%OBS_EXE%" --collection "Cricket Broadcast Studio"
)

echo.
echo ==================================================
echo   SAB READY HAI!
echo   - Server window ko khula rehne dein.
echo   - OBS aur Chrome apne aap khul gaye hain.
echo ==================================================
timeout /t 5
exit