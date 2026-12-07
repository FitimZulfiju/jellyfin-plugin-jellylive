# LiveFin

**LiveFin** is a compiled C# (`.NET 10`) Jellyfin plugin that replaces Jellyfin's default Live TV screen with a fast, theme-adaptive **Xtream / TiviMate-style** interface — while staying 100% native to Jellyfin under the hood.

No extra containers, no separate login, no custom transcoder, and zero conflicts with other Jellyfin UI plugins.

## Highlights

- **3-Pane Live TV:** Categories (`group-title` parsed straight from Jellyfin's M3U tuners), **★ Favorites**, **◷ Recently Watched**, fast searchable channel list with logos, channel numbers, live **Now Playing** progress bars, inline HLS player, **Now & Next** EPG, and `↑` / `↓` keyboard zapping.
- **Resizable 50/50 VOD Browser:** Browse your Jellyfin Movie & Series libraries (including IPTV `.strm` VOD libraries) in a responsive poster grid with a draggable splitter (`22%–78%`, double-click to reset) and instant inline playback (Movies & Series with Season tabs + auto-play next episode).
- **6-Hour EPG Timeline Grid:** Horizontal 30-minute slot TV Guide filtered by category and live search; click any channel or show to tune immediately.
- **Dynamic Live Counts:** Real-time counts for categories, channels, and VOD libraries that update with every keystroke.
- **100% Native Jellyfin:** Uses the signed-in user's Jellyfin `ApiClient` session (multi-user accounts, permissions, per-user Favorites) and Jellyfin's own `ffmpeg` / hardware-accelerated HLS transcoding (with clean `LiveStreams/Close` & `ActiveEncodings` teardown on channel switch or exit).
- **Automatic Theme Inheritance:** Adapts background, surfaces, text, accent, light/dark mode, and font to your active Jellyfin theme (stock Dark/Light/Blue Radiance/Purple Haze/Apple TV, SleekFin, ElegantFin, etc.).
- **Non-Intrusive:** Full-viewport single top bar with **← Home** and **Classic View** buttons; never modifies Jellyfin's Admin Dashboard (`#/dashboard/livetv`) or other plugins' DOM.

## Requirements

- **Jellyfin Server** `12.4.0+` (`.NET 10`)
- **[File Transformation](https://github.com/IAmParadox27/jellyfin-plugin-file-transformation)** plugin (for automatic UI injection into Jellyfin Web)
- At least one **Live TV M3U Tuner** configured in Jellyfin (works with Dispatcharr, Threadfin, xTeVe, or any raw M3U)

## Installation

### Option 1: Jellyfin Plugin Repository (1-Click, once published)
1. In Jellyfin, open **Dashboard → Plugins → Manage Repositories** and add:
   ```text
   https://raw.githubusercontent.com/FitimZulfiju/jellyfin-plugin-livefin/main/manifest.json
   ```
2. Open **Catalog**, find **LiveFin**, click **Install**, and restart Jellyfin.
3. Hard-refresh Jellyfin Web (`Ctrl+Shift+R`) and open **Live TV**.

### Option 2: Build & Sideload Locally
```bash
dotnet build Jellyfin.Plugin.LiveFin/Jellyfin.Plugin.LiveFin.csproj -c Release
```
Copy `Jellyfin.Plugin.LiveFin/bin/Release/net10.0/Jellyfin.Plugin.LiveFin.dll` into:
```text
<jellyfin-config>/plugins/LiveFin_0.3.4.0/
```
Restart Jellyfin and hard-refresh the browser (`Ctrl+Shift+R`).

## Configuration

Open **Dashboard → Plugins → LiveFin** to configure:

| Setting | Default | Description |
| --- | --- | --- |
| **Enable LiveFin UI** | `true` | Toggle LiveFin injection on or off. |
| **Open LiveFin by default on Live TV** | `true` | Opens LiveFin automatically on `#/livetv` (users can still click **Classic View** anytime). |
| **M3U Category Cache (minutes)** | `30` | How long parsed M3U `group-title` categories stay cached in memory. |
| **Pinned Categories** | *(empty)* | Comma-separated prefixes (e.g. `Sports, Cinema, UK/US`) to pin at the top of the category list. |

Click **Refresh M3U Categories Now** after adding or renaming channel groups in your M3U provider.

## Keyboard Shortcuts (Live TV)

| Key | Action |
| --- | --- |
| `/` | Focus search bar |
| `↑` / `↓` | Zap to previous / next channel |
| `F` | Toggle player fullscreen |

## Architecture

```text
Jellyfin.Plugin.LiveFin/
├── Plugin.cs                             # BasePlugin<PluginConfiguration> + Dashboard menu registration
├── PluginServiceRegistrator.cs           # DI registration (M3uCategoryService + FileTransformationRegistrar)
├── Api/LiveFinController.cs              # /LiveFin/bootstrap, /refresh-categories, /app.js, /app.css
├── Configuration/
│   ├── PluginConfiguration.cs            # Plugin settings model
│   └── configPage.html                   # Jellyfin Dashboard configuration page
├── Services/
│   ├── M3uCategoryService.cs             # Reads Jellyfin LiveTvOptions M3U tuners & caches group-title map
│   └── FileTransformationRegistrar.cs    # Reflection hook into File Transformation for index.html injection
└── Web/
    ├── app.js                            # Self-contained Live TV, VOD, and EPG frontend
    └── app.css                           # Scoped (.lf-*) theme-adaptive styles
```

## Contributing

Contributions, bug reports, and UI ideas are welcome! See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE)
