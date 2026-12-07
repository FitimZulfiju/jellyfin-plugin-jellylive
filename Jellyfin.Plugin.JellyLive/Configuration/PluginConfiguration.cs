namespace Jellyfin.Plugin.JellyLive.Configuration;

public sealed class PluginConfiguration : BasePluginConfiguration
{
    /// <summary>
    /// Enable JellyLive custom Live TV UI injection.
    /// </summary>
    public bool Enabled { get; set; } = true;

    /// <summary>
    /// Automatically open the JellyLive Xtream-style view when navigating to Live TV.
    /// Users can always toggle back to the stock Jellyfin view.
    /// </summary>
    public bool ReplaceDefaultLiveTvView { get; set; } = true;

    /// <summary>
    /// Default tab when opening JellyLive: "live", "vod", or "epg".
    /// </summary>
    public string DefaultTab { get; set; } = "live";

    /// <summary>
    /// Show the VOD tab inside JellyLive.
    /// </summary>
    public bool ShowVodTab { get; set; } = true;

    /// <summary>
    /// Which Jellyfin Movie/TV libraries appear in the VOD tab:
    /// "iptv_only" (libraries named IPTV/VOD), "all" (all Movie/TV libraries), or "custom".
    /// </summary>
    public string VodLibraryMode { get; set; } = "iptv_only";

    /// <summary>
    /// Optional comma-separated list of exact library names when VodLibraryMode is "custom".
    /// </summary>
    public string CustomVodLibraries { get; set; } = string.Empty;

    /// <summary>
    /// Show the EPG Guide tab inside JellyLive.
    /// </summary>
    public bool ShowEpgTab { get; set; } = true;

    /// <summary>
    /// Cache duration in minutes for parsed M3U group-title categories.
    /// </summary>
    public int CategoryCacheMinutes { get; set; } = 30;

    /// <summary>
    /// Optional comma-separated list of category prefixes to pin at the top.
    /// </summary>
    public string PinnedCategories { get; set; } = string.Empty;

    /// <summary>
    /// Optional newline- or comma-separated XMLTV EPG URLs (.xml or .xml.gz)
    /// used as a fallback when Jellyfin's built-in guide has no programs.
    /// </summary>
    public string FallbackXmltvUrls { get; set; } = string.Empty;

    /// <summary>
    /// Cache duration in minutes for parsed fallback XMLTV EPG feeds.
    /// </summary>
    public int EpgCacheMinutes { get; set; } = 120;
}
