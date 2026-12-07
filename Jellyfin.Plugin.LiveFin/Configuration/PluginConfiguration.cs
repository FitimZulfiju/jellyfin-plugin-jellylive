using MediaBrowser.Model.Plugins;

namespace Jellyfin.Plugin.LiveFin.Configuration;

public sealed class PluginConfiguration : BasePluginConfiguration
{
    /// <summary>
    /// Enable LiveFin custom Live TV UI injection.
    /// </summary>
    public bool Enabled { get; set; } = true;

    /// <summary>
    /// Automatically open the LiveFin Xtream-style view when navigating to Live TV.
    /// Users can always toggle back to the stock Jellyfin view.
    /// </summary>
    public bool ReplaceDefaultLiveTvView { get; set; } = true;

    /// <summary>
    /// Cache duration in minutes for parsed M3U group-title categories.
    /// </summary>
    public int CategoryCacheMinutes { get; set; } = 30;

    /// <summary>
    /// Optional comma-separated list of category prefixes to pin at the top.
    /// </summary>
    public string PinnedCategories { get; set; } = string.Empty;
}
