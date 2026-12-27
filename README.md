# Glowline v26 (Electron)

Synced lyrics floating over your Windows desktop, for the Spotify and Apple Music desktop apps. Spotify Premium is not needed.
This is the Electron rewrite of the Rust v25 (which stays on the `main` branch).

## Download
Open **Actions → Windows build**, pick the latest green run and download `Glowline-v26-windows`.
Run the portable `.exe` (or unpack the `.zip` and run `Glowline.exe`). Close v25 first. The app is not code signed, so Windows SmartScreen may warn about it.

## Develop
    npm install
    npm start
    npm test
    npm run dist

## What is inside
- `src/main` – windows, tray, hotkeys, settings, player state and lyrics (LRCLIB)
- `src/ui` – the settings window (React + TypeScript + Framer Motion)
- `src/renderer` – the desktop overlay and all 37 styles (Canvas 2D)
- `src/helpers` – PowerShell helpers: media session, artist picture (MusicBrainz + Spotify oEmbed), audio peak level, media keys
- `assets` – fonts (SIL Open Font License, licences included) and icons

Settings are read from `%APPDATA%\Glowline\settings.txt`, the same file v25 used.

## Magyar
A Glowline v26 az Electronra átírt változat. Letöltés: **Actions → Windows build**, a legutóbbi zöld futásból a `Glowline-v26-windows`. Előtte zárd be a v25-öt (Ctrl+Alt+Shift+Q). Spotify Premium nem kell.
