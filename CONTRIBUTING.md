# Contributing to JellyLive

Thanks for helping improve **JellyLive**!

## Development Setup

### Prerequisites
- [.NET 10 SDK](https://dotnet.microsoft.com/download) (or newer)
- Node.js 20+ (optional, for `node --check` syntax validation on `Web/app.js`)
- A local or test Jellyfin `12.4.0+` server with the **File Transformation** plugin installed

### Building Locally
```bash
node --check Jellyfin.Plugin.JellyLive/Web/app.js
dotnet build Jellyfin.Plugin.JellyLive/Jellyfin.Plugin.JellyLive.csproj -c Release
```

The compiled plugin is output to:
```text
Jellyfin.Plugin.JellyLive/bin/Release/net10.0/Jellyfin.Plugin.JellyLive.dll
```

### Testing Against Jellyfin
1. Copy `Jellyfin.Plugin.JellyLive.dll` into `<jellyfin-config>/plugins/JellyLive_<version>/`.
2. Restart Jellyfin and hard-refresh Jellyfin Web (`Ctrl+Shift+R`).
3. Verify both:
   - Viewer Live TV (`#/livetv`): JellyLive opens cleanly, theme matches, and streams tear down on exit.
   - Admin Live TV (`#/dashboard/livetv`): Stock Jellyfin admin screen remains untouched.

## Design Guidelines
- **Stay 100% native to Jellyfin:** Do not introduce external server dependencies, extra containers, or custom auth layers.
- **Zero plugin conflicts:** Prefix all CSS classes with `.lf-` and IDs with `#jellylive-` / `#lf-`. Avoid mutating Jellyfin's or third-party theme plugins' DOM outside `#jellylive-root`.
- **Clean stream teardown:** Any playback path must release `ActiveEncodings` and `LiveStreamId` on switch, close, or unload.

## Releasing (Maintainers)
1. Bump `<Version>`, `<AssemblyVersion>`, and `<FileVersion>` in `Jellyfin.Plugin.JellyLive/Jellyfin.Plugin.JellyLive.csproj` (and `version` in `build.yaml`).
2. Commit to `main` and push a tag `vX.Y.Z` (e.g. `git tag v0.4.0 && git push origin v0.4.0`).
3. The `Release Plugin` GitHub Actions workflow builds the `.zip`, calculates its MD5 checksum, creates the GitHub Release, and updates `manifest.json` automatically.
