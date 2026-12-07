# LiveFin — Modern Xtream-Style Live TV UI for Jellyfin

**LiveFin** is a compiled C# (.NET 10) Jellyfin plugin that replaces Jellyfin's default Live TV guide with a fast, 3-pane **Xtream / TiviMate-style** Live TV interface — while keeping Jellyfin's native multi-user login, per-user favorites, and server-side `ffmpeg` transcoding.

## Features
- **Real M3U Categories (`group-title`)**: Parses Jellyfin's configured M3U tuner(s) server-side and groups channels automatically (works with Dispatcharr, Threadfin, xTeVe, or raw M3U).
- **3-Pane Xtream Layout**: Categories & Search | Channel List (logos, numbers, Now Playing + progress bars, per-user ★ Favorites) | Live Player + Now & Next EPG + `↑`/`↓` zapping.
- **Native Multi-User & Transcoding**: Uses the signed-in Jellyfin user's `ApiClient` session and Jellyfin's HLS transcoder (plays `mp2t` / HEVC / AC3 streams cleanly in any browser) with clean stream teardown on channel switch.
- **One-Click Classic View Toggle**: Switch back to stock Jellyfin Live TV anytime.

## Prerequisites
- Jellyfin `12.4.0+` (`.NET 10`)
- [File Transformation](https://github.com/IAmParadox27/jellyfin-plugin-file-transformation) plugin (for automatic UI injection)

## Local Build
```bash
dotnet build Jellyfin.Plugin.LiveFin/Jellyfin.Plugin.LiveFin.csproj -c Release
```
Copy `Jellyfin.Plugin.LiveFin.dll` into `<jellyfin-config>/plugins/LiveFin_0.1.0.0/` and restart Jellyfin.
