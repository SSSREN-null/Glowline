@echo off
cd /d "%~dp0"
cargo build --release --offline && copy /y target\release\glowline.exe Glowline.exe
pause
