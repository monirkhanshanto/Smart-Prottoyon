@echo off
cd /d "%~dp0"
echo Smart Prottoyon V4 - local admin setup
echo Open http://127.0.0.1:8080/online-admin/ after configuration.
echo Press Ctrl+C to stop. Do not expose this server to the Internet.
py -3 -m http.server 8080 --bind 127.0.0.1
if errorlevel 1 python -m http.server 8080 --bind 127.0.0.1
pause
