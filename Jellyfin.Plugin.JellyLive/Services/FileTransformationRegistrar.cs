namespace Jellyfin.Plugin.JellyLive.Services;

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
                _logger.LogWarning("JellyLive: Jellyfin.Plugin.FileTransformation was not found. Install File Transformation to auto-inject the JellyLive UI.");
                return Task.CompletedTask;
            }

            var pluginInterface = ftAssembly.GetType("Jellyfin.Plugin.FileTransformation.PluginInterface");
            var registerMethod = pluginInterface?.GetMethod("RegisterTransformation");
            if (registerMethod is null)
            {
                _logger.LogWarning("JellyLive: FileTransformation.PluginInterface.RegisterTransformation method not found.");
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
            _logger.LogInformation("JellyLive: registered index.html transformation with File Transformation plugin.");
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "JellyLive: failed to register File Transformation hook.");
        }

        return Task.CompletedTask;
    }

    public Task StopAsync(CancellationToken cancellationToken) => Task.CompletedTask;
}

public static class IndexHtmlTransformer
{
    private const string Marker = "<!-- JellyLive-UI -->";
    private static readonly string BootStamp = DateTimeOffset.UtcNow.ToUnixTimeSeconds().ToString(CultureInfo.InvariantCulture);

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

        var version = typeof(Plugin).Assembly.GetName().Version?.ToString() ?? "0.4.9.0";
        var cacheKey = $"{version}-{BootStamp}";
        var injection = $"""
            {Marker}
            <link rel="stylesheet" href="/JellyLive/app.css?v={cacheKey}" />
            <script src="/JellyLive/app.js?v={cacheKey}" defer></script>
            """;

        var closeBody = contents.LastIndexOf("</body>", StringComparison.OrdinalIgnoreCase);
        if (closeBody < 0 || contents.IndexOf("<html", StringComparison.OrdinalIgnoreCase) < 0)
        {
            // Never inject HTML tags into non-HTML files (e.g. webpack chunks like session-login-index-html.*.chunk.js)
            return contents;
        }

        return contents.Insert(closeBody, injection + "\n");
    }
}
