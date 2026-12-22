# Apple Music Motion Cover

An [Audion](https://github.com/dupitydumb/Audion) plugin that fetches and loops Apple Music animated album covers (`motionDetailSquare` and `motionDetailTall`) and blends them seamlessly into the Fullscreen Player background.

No backend server, API key, or Apple Developer account is required.

## Features

- **All player surfaces:** Plays muted, looping animated covers over:
  - Fullscreen Player (desktop & mobile)
  - Player Bar thumbnail
  - Album Detail header (matches the viewed album, even when another track is playing)
- **Seamless Apple Music-style Fullscreen background:**
  - **Desktop:** Synced blurred ambient MP4 backdrop with Apple Music's official artwork palette scrim and color-matched cover glow.
  - **Mobile Portrait:** Full-bleed edge-faded 3:4 tall motion artwork (`motionDetailTall`) that switches back to the ambient blurred backdrop automatically when Lyrics mode is open.
  - **Contrast protection:** Automatically darkens bright album background colors so white titles and lyrics stay readable.
  - **Static fallback:** Tracks without motion artwork leave Audion's default `MeshGradientBg` untouched.
- **Direct MP4 playback:** Resolves Apple's HLS playlists directly to SDR H.264 `.mp4` streams (`768x768` for `720p`, `1080x1080` for `1080p`) for smooth native playback on Windows WebView2, macOS WebKit, Linux, and Android, with automatic `api.fetchBlob` and MSE fallbacks.
- **Dedicated modal UI:** Click **Motion Cover** in the player bar menu (or mobile home) to open a 3-tab modal:
  - **Now Playing:** Live animated preview, extracted Apple Music color swatches, refresh lookup, and one-click `.mp4` URL copy.
  - **Search:** Search Apple Music albums and preview their motion covers directly.
  - **Settings:** Toggle surfaces, fullscreen backdrop mode, ambient blur (`30–100px`), desktop edge-feathering, video resolution, pause behavior, storefront region, and cache management.
- **Smart caching & power behavior:**
  - Caches lookups locally in `api.storage` (30 days for hits, 7 days for misses, max 300 entries).
  - Loops continuously while paused by default (configurable), pauses automatically when the window is hidden, and respects `prefers-reduced-motion` and Audion's low-power mode.

## Installation

### From Audion Plugin Marketplace
Open **Settings → Plugins → Marketplace** in Audion and install **Apple Music Motion Cover** once published.

### Manual Install
1. Copy this folder (`apple-music-motion-cover`) into Audion's plugins directory:
   - **Windows:** `%APPDATA%\com.audionplayer.audion\plugins\apple-music-motion-cover\`
   - **macOS:** `~/Library/Application Support/com.audionplayer.audion/plugins/apple-music-motion-cover/`
   - **Linux:** `~/.local/share/com.audionplayer.audion/plugins/apple-music-motion-cover/`
2. Restart Audion (or reload plugins in Plugin Manager) and enable **Apple Music Motion Cover**.

## Settings

Open the **Motion Cover** button in the player bar menu and go to **Settings**:

| Setting | Default | Description |
| --- | --- | --- |
| Enable animated album covers | On | Master toggle for overlays and fullscreen backdrop |
| Pause animation when audio is paused | Off (keep loop) | Pause looping videos when playback pauses |
| Display Surfaces | All On | Independently toggle Fullscreen Player, Player Bar, and Album Detail |
| Fullscreen Backdrop style | `Auto` | `Auto` (Ambient Desktop / Full-Bleed Mobile), `Ambient Blurred Video`, `Full-Bleed Edge-Fade`, `Apple Palette Only`, or `Off` |
| Ambient blur | `64px` | Blur radius (`30–100px`) for the ambient fullscreen video backdrop |
| Feather desktop cover edges | Off | Softly blends the desktop cover card edges into the ambient backdrop |
| Preferred resolution | `720p` | `720p` (`768x768`) or `1080p` (`1080x1080`) SDR H.264 MP4 |
| Apple Music storefront | `us` | Two-letter ISO country code used for iTunes & Apple Music lookups (e.g., `us`, `gb`, `jp`, `id`) |

## How It Works

1. Looks up the album ID via the public iTunes Search API (`itunes.apple.com/search`).
2. Fetches the public Apple Music album page (`music.apple.com/{storefront}/album/{id}`) through Audion's Rust `api.fetch` proxy and reads `motionDetailSquare`, `motionDetailTall`, and `previewFrame` palette colors from the embedded `serialized-server-data` JSON.
3. Parses the `.m3u8` master and media playlists to extract the direct SDR H.264 `.mp4` URL on `mvod.itunes.apple.com`.
4. Overlays a muted `<video>` on top of the existing static `<img>` (keeping the static image underneath as an instant poster and fallback).

## Permissions

| Permission | Reason |
| --- | --- |
| `player:read` | Read the current track metadata and playback state |
| `network:fetch` | Query public iTunes/Apple Music endpoints and load video streams without CORS issues |
| `storage:local` | Persist plugin settings and the local artwork lookup cache |
| `ui:inject` | Inject `<video>` overlays, the fullscreen backdrop layer, and the player bar modal UI |

All network and video URLs are strictly restricted to HTTPS hosts on `*.apple.com` and `*.mzstatic.com`.

## License

MIT
