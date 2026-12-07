using System.Runtime.Loader;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Newtonsoft.Json.Linq;

namespace Jellyfin.Plugin.LiveFin.Services;

public sealed class FileTransformationRegistrar : IHostedService
{
    private static readonly Guid TransformationId = Guid.Parse("2b8e4c19-7d3a-4f10-a91e-6c5d8b3e1a04");
    private readonly ILogger<FileTransformationRegistrar> _logger;

    public FileTransformationRegistrar(ILogger<FileTransformationRegistrar> logger)
    {
        _logger = logger;
    }

    public Task StartAsync(CancellationToken cancellationToken)
    {
        try
        {
            var ftAssembly = AssemblyLoadContext.All
                .SelectMany(ctx => ctx.Assemblies)
                .FirstOrDefault(a => a.FullName?.Contains("Jellyfin.Plugin.FileTransformation", StringComparison.OrdinalIgnoreCase) == true);

            if (ftAssembly is null)
            {
                _logger.LogWarning("LiveFin: Jellyfin.Plugin.FileTransformation was not found. Install File Transformation to auto-inject the LiveFin UI.");
                return Task.CompletedTask;
            }

            var pluginInterface = ftAssembly.GetType("Jellyfin.Plugin.FileTransformation.PluginInterface");
            var registerMethod = pluginInterface?.GetMethod("RegisterTransformation");
            if (registerMethod is null)
            {
                _logger.LogWarning("LiveFin: FileTransformation.PluginInterface.RegisterTransformation method not found.");
                return Task.CompletedTask;
            }

            var payload = new JObject
            {
                ["id"] = TransformationId.ToString(),
                ["fileNamePattern"] = "index.html",
                ["callbackAssembly"] = typeof(IndexHtmlTransformer).Assembly.FullName,
                ["callbackClass"] = typeof(IndexHtmlTransformer).FullName,
                ["callbackMethod"] = nameof(IndexHtmlTransformer.Transform)
            };

            registerMethod.Invoke(null, [payload]);
            _logger.LogInformation("LiveFin: registered index.html transformation with File Transformation plugin.");
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "LiveFin: failed to register File Transformation hook.");
        }

        return Task.CompletedTask;
    }

    public Task StopAsync(CancellationToken cancellationToken) => Task.CompletedTask;
}

public static class IndexHtmlTransformer
{
    private const string Marker = "<!-- LiveFin-UI -->";

    public static string Transform(object payload)
    {
        string? contents = payload switch
        {
            string s => s,
            JObject jo => jo["contents"]?.Value<string>() ?? jo["Contents"]?.Value<string>(),
            _ => (payload.GetType().GetProperty("Contents") ?? payload.GetType().GetProperty("contents"))?.GetValue(payload) as string
        };

        if (string.IsNullOrEmpty(contents) || contents.Contains(Marker, StringComparison.Ordinal))
        {
            return contents ?? string.Empty;
        }

        if (Plugin.Instance?.Configuration.Enabled == false)
        {
            return contents;
        }

        var version = typeof(Plugin).Assembly.GetName().Version?.ToString() ?? "0.1.0.0";
        var injection = $"""
            {Marker}
            <link rel="stylesheet" href="/LiveFin/app.css?v={version}" />
            <script src="/LiveFin/app.js?v={version}" defer></script>
            """;

        var closeBody = contents.LastIndexOf("</body>", StringComparison.OrdinalIgnoreCase);
        if (closeBody < 0)
        {
            return contents + injection;
        }

        return contents.Insert(closeBody, injection + "\n");
    }
}
