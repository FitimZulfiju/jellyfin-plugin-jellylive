namespace Jellyfin.Plugin.JellyLive;

public sealed class Plugin : BasePlugin<PluginConfiguration>, IHasWebPages
{
    public static readonly Guid PluginGuid = Guid.Parse("7f4c9a2e-3b18-4d6f-9e52-8a1c6d4b2f90");

    public Plugin(IApplicationPaths applicationPaths, IXmlSerializer xmlSerializer)
        : base(applicationPaths, xmlSerializer)
    {
        Instance = this;
    }

    public static Plugin? Instance { get; private set; }

    public override string Name => "JellyLive";

    public override Guid Id => PluginGuid;

    public override string Description => "Theme-adaptive Xtream / TiviMate-style Live TV, VOD, and 6-hour EPG UI for Jellyfin with M3U group-title categories, optional fallback XMLTV EPG, and native multi-user HLS playback.";

    public IEnumerable<PluginPageInfo> GetPages()
    {
        return
        [
            new PluginPageInfo
            {
                Name = Name,
                DisplayName = "JellyLive",
                EnableInMainMenu = true,
                MenuIcon = "live_tv",
                EmbeddedResourcePath = string.Format(
                    CultureInfo.InvariantCulture,
                    "{0}.Configuration.configPage.html",
                    GetType().Namespace)
            }
        ];
    }
}
