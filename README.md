# Glowline

Synced lyrics over your Windows desktop for the **Spotify** and **Apple Music** desktop apps. Spotify Premium is not needed.

Built with Electron, React, TypeScript and Framer Motion.

## Features

- **Windowed mode:** click-through lyrics on your desktop with 37 styles.
- **Big screen mode:** 11 full screen animated styles (Spotlight, Poster, Vinyl, Stream, Aurora, Emoji, Typewriter, Cascade, Warp, Glitch, Bubbles).
- Background colors blended from the album cover, and a beat reaction.
- Emojis picked from the words of the lyrics (Emoji and Bubbles styles).
- Local timed `.lrc` files: drop one onto the settings window.
- English and Hungarian interface.

## Download (no coding needed)

1. Sign in to GitHub and open the **Actions** tab, then **Windows build**.
2. Open the newest run with a green check mark.
3. Under **Artifacts**, download `Glowline-v26-windows` and unpack it.
4. Run `Glowline-v26.0.0-portable.exe`.

The app is not code signed, so Windows SmartScreen may warn you. Choose **More info → Run anyway** only if you trust this repository. GitHub deletes old artifacts after a while; if none is available, build it yourself.

## Build from source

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
3. Closing the window keeps Glowline running next to the clock.

| Shortcut | Action |
| --- | --- |
| `Ctrl+Alt+Shift+F` | Switch between windowed and big screen |
| `Ctrl+Alt+Shift+H` | Hide or show the lyrics |
| `Ctrl+Alt+Shift+Q` | Quit |

## Troubleshooting

- **No lyrics:** the song may have no timed lyrics on LRCLIB. Drop your own `.lrc` file onto the settings window.
- **Lyrics are early or late:** adjust the timing in the settings. Word highlighting is estimated from line timing.
- **Big screen covers everything:** press `Ctrl+Alt+Shift+F`. It uses the main display only.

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

**Letöltés:** jelentkezz be a GitHubra, nyisd meg az **Actions → Windows build** részt, a legfrissebb zöld futásból töltsd le a `Glowline-v26-windows` csomagot, csomagold ki, és indítsd el a portable `.exe`-t.

**Forrásból:** telepítsd a Gitet és a Node.js 22-t, majd futtasd a fenti `git clone`, `npm install`, `npm start` parancsokat.
