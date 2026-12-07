<p align="center">
  <img src="assets/logo.png" alt="JellyLive Logo" width="128" height="128" />
</p>

<h1 align="center">JellyLive</h1>

**JellyLive** is a compiled C# (`.NET 10`) Jellyfin plugin that replaces Jellyfin's default Live TV screen with a fast, theme-adaptive **Xtream / TiviMate-style** interface — while staying 100% native to Jellyfin under the hood.

No extra containers, no separate login, no custom transcoder, and zero conflicts with other Jellyfin UI plugins.

## Highlights

- **3-Pane Live TV:** Categories (`group-title` parsed straight from Jellyfin's M3U tuners), **★ Favorites**, **◷ Recently Watched**, fast searchable channel list with logos, channel numbers, live **Now Playing** progress bars, inline HLS player, **Now & Next** EPG, and `↑` / `↓` keyboard zapping.
- **Resizable 50/50 VOD Browser:** Browse your Jellyfin Movie & Series libraries (including IPTV `.strm` VOD libraries) in a responsive poster grid with a draggable splitter (`22%–78%`, double-click to reset) and instant inline playback (Movies & Series with Season tabs + auto-play next episode).
- **6-Hour EPG Timeline Grid:** Horizontal 30-minute slot TV Guide filtered by category and live search; click any channel or show to tune immediately.
- **Dynamic Live Counts:** Real-time counts for categories, channels, and VOD libraries that update with every keystroke.
- **100% Native Jellyfin:** Uses the signed-in user's Jellyfin `ApiClient` session (multi-user accounts, permissions, per-user Favorites) and Jellyfin's own `ffmpeg` / hardware-accelerated HLS transcoding (with clean `LiveStreams/Close` & `ActiveEncodings` teardown on channel switch or exit).
- **Automatic Theme Inheritance:** Adapts background, surfaces, text, accent, light/dark mode, and font to your active Jellyfin theme (stock Dark/Light/Blue Radiance/Purple Haze/Apple TV, SleekFin, ElegantFin, etc.).
- **Non-Intrusive:** Full-viewport single top bar with **← Home** and **Classic View** buttons; never modifies Jellyfin's Admin Dashboard (`#/dashboard/livetv`) or other plugins' DOM.

## Screenshots

### Live TV — 3-Pane Xtream-Style View
![JellyLive Live TV](assets/screenshots/live-tv.png)

### VOD — Resizable 50/50 Poster Grid & Inline Player
![JellyLive VOD](assets/screenshots/vod.png)

### EPG Guide — 6-Hour Horizontal Timeline
![JellyLive EPG Guide](assets/screenshots/epg-guide.png)

### Admin Settings — Live Diagnostics, Presets & Native Refresh Actions
![JellyLive Settings](assets/screenshots/settings.png)

## Requirements

- **Jellyfin Server** `12.4.0+` (`.NET 10`)
- **[File Transformation](https://github.com/IAmParadox27/jellyfin-plugin-file-transformation)** plugin (for automatic UI injection into Jellyfin Web)
- At least one **Live TV M3U Tuner** configured in Jellyfin (works with Dispatcharr, Threadfin, xTeVe, or any raw M3U)

## Installation

### Option 1: Jellyfin Plugin Repository (1-Click, once published)
1. In Jellyfin, open **Dashboard → Plugins → Manage Repositories** and add:
   ```text
   https://raw.githubusercontent.com/FitimZulfiju/jellyfin-plugin-jellylive/main/manifest.json
   ```
2. Open **Catalog**, find **JellyLive**, click **Install**, and restart Jellyfin.
3. Hard-refresh Jellyfin Web (`Ctrl+Shift+R`) and open **Live TV**.

### Option 2: Build & Sideload Locally
```bash
dotnet build Jellyfin.Plugin.JellyLive/Jellyfin.Plugin.JellyLive.csproj -c Release
```
Copy `Jellyfin.Plugin.JellyLive/bin/Release/net10.0/Jellyfin.Plugin.JellyLive.dll` into:
```text
<jellyfin-config>/plugins/JellyLive_0.4.6.0/
```
Restart Jellyfin and hard-refresh the browser (`Ctrl+Shift+R`).

## Feedback

JellyLive is under active development and I want to hear from you:

- Found a bug? Open an issue: https://github.com/FitimZulfiju/jellyfin-plugin-jellylive/issues
- Want a feature? Open a feature request there too.
- Questions or ideas? Start a discussion: https://github.com/FitimZulfiju/jellyfin-plugin-jellylive/discussions

If you like it, starring the repo helps other people find it.

## Configuration

Open **Dashboard → Plugins → JellyLive** to configure:

| Setting | Default | Description |
| --- | --- | --- |
| **Enable JellyLive UI** | `true` | Toggle JellyLive injection on or off (applies live without restarting Jellyfin). |
| **Open JellyLive by default on Live TV** | `true` | Opens JellyLive automatically on `#/livetv` (users can still click **Classic View** anytime). |
| **Default Tab** | `Live TV` | Landing tab when opening JellyLive (`Live TV`, `VOD`, or `EPG Guide`). |
| **Show VOD Tab** | `true` | Toggle the 50/50 split VOD browser tab. |
| **VOD Tab Libraries** | `IPTV / VOD libraries only` | Keeps native Jellyfin Movies/Shows separate from IPTV VOD by default; optionally switch to **All Movie & TV libraries** or **Custom library names**. |
| **Show EPG Guide Tab** | `true` | Toggle the 6-hour horizontal TV Guide tab. |
| **Pinned Categories** | *(empty)* | Comma-separated prefixes (e.g. `Sports, Cinema, UK/US`) to pin at the top of the category list. |
| **M3U Category Cache (minutes)** | `30` | How long parsed M3U `group-title` categories stay cached in memory. |
| **Fallback XMLTV EPG URLs** | *(empty)* | Optional `.xml` / `.xml.gz` XMLTV feeds used whenever Jellyfin's built-in guide has no programs for a channel. Includes 1-click [EPGShare01](https://epgshare01.online/epgshare01/) country presets (`+ UK`, `+ US`, `+ DK`, `+ DE`, `+ AL`, `+ FR`, `+ ES`, `+ IT`). |
| **Fallback EPG Cache (minutes)** | `120` | How long parsed fallback XMLTV feeds stay cached in memory. |

Use the built-in action bar (**Refresh M3U Categories**, **Refresh Fallback EPG**, **Refresh Jellyfin Live TV**, **Scan Jellyfin Libraries**) to trigger live-tracked refreshes right from the settings page.

## Keyboard Shortcuts (Live TV)

| Key | Action |
| --- | --- |
| `/` | Focus search bar |
| `↑` / `↓` | Zap to previous / next channel |
| `F` | Toggle player fullscreen |

## Architecture

```text
Jellyfin.Plugin.JellyLive/
├── Plugin.cs                             # BasePlugin<PluginConfiguration> + Dashboard menu registration
├── PluginServiceRegistrator.cs           # DI registration (M3U categories, XMLTV EPG, FileTransformation)
├── Api/JellyLiveController.cs              # /JellyLive/bootstrap, /epg, /status, /refresh-*, /app.js, /app.css, /logo.png
├── Configuration/
│   ├── PluginConfiguration.cs            # Plugin settings model
│   └── configPage.html                   # 2-column Jellyfin Dashboard configuration page
├── Services/
│   ├── M3uCategoryService.cs             # Reads Jellyfin LiveTvOptions M3U tuners & caches group-title map
│   ├── XmltvEpgService.cs                # Optional fallback XMLTV (.xml / .xml.gz) parser & channel matcher
│   └── FileTransformationRegistrar.cs    # Reflection hook into File Transformation for index.html injection
└── Web/
    ├── app.js                            # Self-contained Live TV, VOD, and EPG frontend
    ├── app.css                           # Scoped (.lf-*) theme-adaptive styles
    └── logo.png                          # Embedded JellyLive logo mark
```

## Contributing

Contributions, bug reports, and UI ideas are welcome! See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE)
