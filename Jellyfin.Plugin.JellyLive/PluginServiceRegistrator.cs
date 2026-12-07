namespace Jellyfin.Plugin.JellyLive;

public sealed class PluginServiceRegistrator : IPluginServiceRegistrator
{
    public void RegisterServices(IServiceCollection serviceCollection, IServerApplicationHost applicationHost)
    {
        serviceCollection.AddSingleton<M3uCategoryService>();
        serviceCollection.AddSingleton<XmltvEpgService>();
        serviceCollection.AddHostedService<FileTransformationRegistrar>();
    }
}
