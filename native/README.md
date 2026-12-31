# Glowline for Blood · Windows x64 preview

Extract the entire archive. Run Demo.cmd, then choose Követés (Follow). Drag a UTF-8 timed .lrc file onto Glowline.cmd while playing its track in Spotify or Apple Music. Alternatively put Artist - Title.lrc next to the executable. Open the CMD launcher rather than the bare EXE so Windows can supply playback data. Windows PowerShell must permit local scripts.

The Follow button freezes or resumes the display without pausing playback. Earlier and Later adjust timing by 50 ms. Press the offset to reset it. Full screen toggles the native window.

This is a prototype with one layout and line timing. It does not include automatic lyrics retrieval, album artwork, the 21 screen styles, word effects, tray or click-through desktop overlay. The Windows helper writes a temporary session snapshot and removes it on normal exit.

## Magyar

Csomagold ki a teljes ZIP-et. A demóhoz indítsd el a Demo.cmd fájlt, majd kattints a Követés gombra. Élő használathoz indíts el egy dalt, és húzd a hozzá tartozó UTF-8 kódolású .lrc fájlt a Glowline.cmd fájlra. A felirat időzítését 50 ms-os lépésekben állíthatod. A középső értékre kattintva visszaáll a nulla.

## Build

See .github/workflows/blood.yml in the blood-native branch. The workflow pins Blood 0.0.28 and its SDK, exposes the dispatch helper in the temporary SDK checkout and grants the example package filesystem access. The event loop follows the Blood MIT-licensed ui.Window runner. See LICENSE-Blood.txt.
