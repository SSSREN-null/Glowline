# ✨ Glowline – Animated Desktop Lyrics Player

**Glowline** is a customizable Windows desktop application designed to transform the way you experience music. It displays synchronized song lyrics directly on your desktop using smooth animations, dynamic visual effects, custom typography, and a fully customizable interface.

Built with performance and visual quality in mind, Glowline combines a lightweight Rust core with a custom graphics rendering engine to create a unique desktop music experience.

---
## 💚 Free & Open Source

Glowline is completely FREE to use.

- 100% free to download and use.
- No subscription required.
- No premium features.
- No hidden costs.
- No paid upgrades.

All features are available without paying anything.

**Enjoy the full Glowline experience for free!** 💚
---

## 🎵 Features

### Real-Time Music Integration
- Spotify desktop application integration.
- Apple Music desktop application integration.
- Automatic detection of currently playing songs.
- Real-time playback position tracking.
- Album artwork support through Windows media controls.
- Spotify artist profile pictures.
- Automatic song metadata detection.

### 🎨 Advanced Lyrics Visualization
Glowline includes **37 different visual styles** for displaying lyrics.

Some of the visual effects include:
- Neon
- Karaoke
- Glitch
- Typewriter
- Aurora
- Galaxy
- Liquid Chrome
- Fire
- Pixel
- 3D
- Lightning
- Particles
- Comet
- Mirror
- And many more.

Each style has its own visual appearance and animation behavior.

### 🖌️ Customization
- 16 available fonts.
- Multiple accent colors.
- Custom color selection.
- Adjustable text size.
- Adjustable font weight.
- Transparency control.
- Background customization.
- Three screen positions.
- Animation speed settings.
- Favorite styles.
- Multiple application icon themes.
- Hungarian and English interface.

### 💬 Messages Mode
Glowline also includes a Messages visualization mode featuring animated message bubbles.

Available customization options:
- Left, center, and right alignment.
- Quick, smooth, and slow animations.
- Accent color customization.
- Message display controls.

### ⚙️ Additional Features
- Adjustable lyric synchronization.
- Support for local `.lrc` lyric files.
- Automatic lyric caching.
- Optional audio-reactive visual effects.
- Windows system tray integration.
- Global keyboard shortcuts.
- Persistent user settings.

---

## 🛠️ Technology Stack

Glowline is primarily developed using **Rust (2021 Edition)**.

### Core Technologies

| Technology | Purpose |
|---|---|
| Rust | Main application logic |
| Win32 API | Native Windows windows and system integration |
| Windows Runtime APIs | Media session detection |
| PowerShell | Windows media integration and helper operations |
| LRCLIB API | Synchronized lyrics retrieval |
| MusicBrainz | Artist identification |
| Spotify oEmbed | Public artist profile images |
| Custom rendering engine | Graphics, animations and visual effects |

### Graphics Engine

Glowline uses a custom software-based graphics rendering engine.

Instead of relying on a conventional web interface, the application draws its interface and visual effects directly using its own rendering system.

The rendering engine handles:
- Pixel-level drawing.
- Text masks.
- Alpha blending.
- Blur effects.
- Color interpolation.
- Animated transitions.
- Dynamic visual effects.
- Transparent desktop overlays.

This approach gives Glowline precise control over how lyrics and animations appear on the desktop.

### Performance

The application is optimized for release builds using:
- Maximum compiler optimization (`opt-level = 3`).
- Link-Time Optimization (LTO).
- A single code generation unit.
- Minimal external dependencies.

The project currently has no external Rust crate dependencies declared in `Cargo.toml`.

---

## 🔄 How Does Glowline Work?

Glowline uses several components working together.

**1. Music Detection
