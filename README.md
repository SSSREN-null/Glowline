# Glowline

Synced lyrics over your Windows desktop for the **Spotify** and **Apple Music** desktop apps. Spotify Premium is not needed.

Built with Electron, React, TypeScript and Framer Motion.

## Features

- **Windowed mode:** click-through lyrics on your desktop with 37 styles.
- **Big screen mode:** 21 full screen animated styles (Spotlight, Poster, Vinyl, Stream, Aurora, Emoji, Typewriter, Cascade, Warp, Glitch, Bubbles, Cinema, Eclipse, Synthwave, Editorial, Duet, Prism, Polaroid, Kinetic stack, Spectrum, Minimal).
- Background colors blended from the album cover, and a beat reaction.
- Emojis picked from the words of the lyrics (Emoji and Bubbles styles).
- Local timed `.lrc` files: open one in the settings window or drag it in. Enhanced LRC word timestamps work in the desktop karaoke and big screen.
- Select the display for the overlay. If that monitor is disconnected, Glowline uses the primary display until it returns.
- Big screen shows the cover and track information when timed lyrics are missing. This is optional in settings.
- English and Hungarian interface.

## Download

**[Download the latest Glowline](https://github.com/SSSREN-null/Glowline/releases/latest)**

Get the file ending in `portable.exe` and run it. No Git, Node.js, installer or GitHub account is needed.

The app is not code signed, so Windows SmartScreen may warn you. Choose **More info → Run anyway** only if you trust this repository.

## Build from source (developers only)

You need Windows 10 or 11, [Git](https://git-scm.com/download/win) and [Node.js](https://nodejs.org) 22.

```powershell
git clone https://github.com/SSSREN-null/Glowline.git
cd Glowline
npm install
npm start          # run the app
npm run dist       # make the .exe and .zip in the dist folder
```

To get later changes, run `git pull` and then `npm install` again.

Checks: `npm test` and `npm run typecheck`.

## How to use

1. Start Glowline, then play a song in Spotify or Apple Music.
2. Pick **Windowed** or **Big screen** in the settings window.
3. Choose **Cinema** for a cover, track progress and lyrics together. The previous and next lines follow the lyrics visibility setting. Press `Ctrl+Alt+Shift+F` to leave full screen.
4. Closing the window keeps Glowline running next to the clock.

| Shortcut | Action |
| --- | --- |
| `Ctrl+Alt+Shift+F` | Switch between windowed and big screen |
| `Ctrl+Alt+Shift+H` | Hide or show the lyrics |
| `Ctrl+Alt+Shift+Q` | Quit |

## Troubleshooting

- **No lyrics:** the song may have no timed lyrics on LRCLIB. Drop your own `.lrc` file onto the settings window.
- **Lyrics are early or late:** adjust the timing in the settings. Word highlighting uses embedded word timestamps when present, or estimates from line timing.
- **Big screen covers everything:** press `Ctrl+Alt+Shift+F`. Choose the overlay monitor using the display selector in settings.

## Project layout

| Folder | Contents |
| --- | --- |
| `src/main` | Windows, tray, hotkeys, settings, lyrics |
| `src/ui` | Settings window and big screen (React) |
| `src/renderer` | Desktop overlay (Canvas 2D) and styles |
| `src/shared` | Logic and data shared by both sides |
| `src/helpers` | PowerShell helpers for media, artist picture, audio level and media keys |
| `assets` | Fonts and icons |

Settings are stored in `%APPDATA%\Glowline\settings.txt`.

## Privacy and credits

Song titles and artist names are sent to [LRCLIB](https://lrclib.net) for lyrics, and to MusicBrainz and Spotify for artist pictures. Fonts are under the SIL Open Font License; the licence files are in `assets/fonts`.

## Magyar

**Letöltés:** nyisd meg a [legfrissebb kiadást](https://github.com/SSSREN-null/Glowline/releases/latest), töltsd le a `portable.exe` végű fájlt, és indítsd el. Semmit sem kell telepíteni.

**Forrásból (fejlesztőknek):** telepítsd a Gitet és a Node.js 22-t, majd futtasd a fenti `git clone`, `npm install`, `npm start` parancsokat.
