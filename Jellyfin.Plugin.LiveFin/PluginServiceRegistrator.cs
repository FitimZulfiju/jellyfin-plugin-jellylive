using Jellyfin.Plugin.LiveFin.Services;
using MediaBrowser.Controller;
using MediaBrowser.Controller.Plugins;
using Microsoft.Extensions.DependencyInjection;

namespace Jellyfin.Plugin.LiveFin;

public sealed class PluginServiceRegistrator : IPluginServiceRegistrator
{
    public void RegisterServices(IServiceCollection serviceCollection, IServerApplicationHost applicationHost)
    {
        serviceCollection.AddSingleton<M3uCategoryService>();
        serviceCollection.AddSingleton<XmltvEpgService>();
        serviceCollection.AddHostedService<FileTransformationRegistrar>();
    }
}
