using System.Globalization;
using System.IO.Compression;
using System.Xml;
using Microsoft.Extensions.Logging;

namespace Jellyfin.Plugin.LiveFin.Services;

public sealed record EpgProgramDto(
    string Title,
    string? Overview,
    DateTimeOffset StartDate,
    DateTimeOffset EndDate);

public sealed record EpgSnapshot(
    DateTimeOffset UpdatedAt,
    int FeedCount,
    int MatchedChannelCount,
    int ProgramCount,
    IReadOnlyDictionary<string, List<EpgProgramDto>> ByNormalizedName);

public sealed class XmltvEpgService
{
    private readonly IHttpClientFactory _httpClientFactory;
    private readonly ILogger<XmltvEpgService> _logger;
    private readonly SemaphoreSlim _refreshLock = new(1, 1);

    private EpgSnapshot? _cache;

    public XmltvEpgService(IHttpClientFactory httpClientFactory, ILogger<XmltvEpgService> logger)
    {
        _httpClientFactory = httpClientFactory;
        _logger = logger;
    }

    public async Task<EpgSnapshot> GetEpgAsync(bool forceRefresh = false, CancellationToken cancellationToken = default)
    {
        var cacheMinutes = Math.Clamp(Plugin.Instance?.Configuration.EpgCacheMinutes ?? 120, 5, 1440);
        var current = _cache;
        if (!forceRefresh && current is not null && (DateTimeOffset.UtcNow - current.UpdatedAt) < TimeSpan.FromMinutes(cacheMinutes))
        {
            return current;
        }

        await _refreshLock.WaitAsync(cancellationToken).ConfigureAwait(false);
        try
        {
            current = _cache;
            if (!forceRefresh && current is not null && (DateTimeOffset.UtcNow - current.UpdatedAt) < TimeSpan.FromMinutes(cacheMinutes))
            {
                return current;
            }

            var snapshot = await BuildSnapshotAsync(cancellationToken).ConfigureAwait(false);
            _cache = snapshot;
            return snapshot;
        }
        finally
        {
            _refreshLock.Release();
        }
    }

    private async Task<EpgSnapshot> BuildSnapshotAsync(CancellationToken cancellationToken)
    {
        var rawUrls = Plugin.Instance?.Configuration.FallbackXmltvUrls ?? string.Empty;
        var urls = rawUrls
            .Split(['\r', '\n', ','], StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
            .Where(u => Uri.TryCreate(u, UriKind.Absolute, out var uri) && (uri.Scheme == Uri.UriSchemeHttp || uri.Scheme == Uri.UriSchemeHttps))
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToList();

        var byName = new Dictionary<string, List<EpgProgramDto>>(StringComparer.OrdinalIgnoreCase);
        if (urls.Count == 0)
        {
            return new EpgSnapshot(DateTimeOffset.UtcNow, 0, 0, 0, byName);
        }

        var windowStart = DateTimeOffset.UtcNow.AddHours(-2);
        var windowEnd = DateTimeOffset.UtcNow.AddHours(12);
        var totalPrograms = 0;

        foreach (var url in urls)
        {
            try
            {
                totalPrograms += await ParseFeedAsync(url, windowStart, windowEnd, byName, cancellationToken).ConfigureAwait(false);
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "LiveFin: failed to fetch/parse fallback XMLTV feed {Url}", url);
            }
        }

        foreach (var list in byName.Values)
        {
            list.Sort((a, b) => a.StartDate.CompareTo(b.StartDate));
        }

        _logger.LogInformation(
            "LiveFin: loaded {ProgramCount} fallback EPG programs across {ChannelCount} channel keys from {FeedCount} feed(s)",
            totalPrograms,
            byName.Count,
            urls.Count);

        return new EpgSnapshot(DateTimeOffset.UtcNow, urls.Count, byName.Count, totalPrograms, byName);
    }

    private async Task<int> ParseFeedAsync(
        string url,
        DateTimeOffset windowStart,
        DateTimeOffset windowEnd,
        Dictionary<string, List<EpgProgramDto>> byName,
        CancellationToken cancellationToken)
    {
        using var client = _httpClientFactory.CreateClient();
        client.Timeout = TimeSpan.FromSeconds(45);
        using var response = await client.GetAsync(url, HttpCompletionOption.ResponseHeadersRead, cancellationToken).ConfigureAwait(false);
        response.EnsureSuccessStatusCode();

        await using var rawStream = await response.Content.ReadAsStreamAsync(cancellationToken).ConfigureAwait(false);
        Stream xmlStream = rawStream;
        var isGzip = url.EndsWith(".gz", StringComparison.OrdinalIgnoreCase)
            || response.Content.Headers.ContentEncoding.Any(e => e.Equals("gzip", StringComparison.OrdinalIgnoreCase))
            || string.Equals(response.Content.Headers.ContentType?.MediaType, "application/gzip", StringComparison.OrdinalIgnoreCase);

        using var gzStream = isGzip ? new GZipStream(rawStream, CompressionMode.Decompress, leaveOpen: true) : null;
        if (gzStream is not null)
        {
            xmlStream = gzStream;
        }

        var channelIdToNames = new Dictionary<string, List<string>>(StringComparer.OrdinalIgnoreCase);
        var programCount = 0;

        var settings = new XmlReaderSettings
        {
            Async = true,
            IgnoreComments = true,
            IgnoreWhitespace = true,
            DtdProcessing = DtdProcessing.Ignore
        };

        using var reader = XmlReader.Create(xmlStream, settings);
        while (await reader.ReadAsync().ConfigureAwait(false))
        {
            if (reader.NodeType != XmlNodeType.Element)
            {
                continue;
            }

            if (reader.Name.Equals("channel", StringComparison.OrdinalIgnoreCase))
            {
                var chId = reader.GetAttribute("id");
                if (string.IsNullOrWhiteSpace(chId))
                {
                    continue;
                }

                var names = new List<string> { NormalizeChannelKey(chId) };
                using var sub = reader.ReadSubtree();
                while (await sub.ReadAsync().ConfigureAwait(false))
                {
                    if (sub.NodeType == XmlNodeType.Element && sub.Name.Equals("display-name", StringComparison.OrdinalIgnoreCase))
                    {
                        var text = await sub.ReadElementContentAsStringAsync().ConfigureAwait(false);
                        var norm = NormalizeChannelKey(text);
                        if (!string.IsNullOrEmpty(norm) && !names.Contains(norm, StringComparer.OrdinalIgnoreCase))
                        {
                            names.Add(norm);
                        }
                    }
                }

                channelIdToNames[chId] = names;
            }
            else if (reader.Name.Equals("programme", StringComparison.OrdinalIgnoreCase))
            {
                var chId = reader.GetAttribute("channel");
                var startRaw = reader.GetAttribute("start");
                var stopRaw = reader.GetAttribute("stop");
                if (string.IsNullOrWhiteSpace(chId) || !TryParseXmltvDate(startRaw, out var start) || !TryParseXmltvDate(stopRaw, out var stop))
                {
                    continue;
                }

                if (stop < windowStart || start > windowEnd)
                {
                    continue;
                }

                string? title = null;
                string? desc = null;
                using var sub = reader.ReadSubtree();
                while (await sub.ReadAsync().ConfigureAwait(false))
                {
                    if (sub.NodeType != XmlNodeType.Element) continue;
                    if (title is null && sub.Name.Equals("title", StringComparison.OrdinalIgnoreCase))
                    {
                        title = (await sub.ReadElementContentAsStringAsync().ConfigureAwait(false)).Trim();
                    }
                    else if (desc is null && sub.Name.Equals("desc", StringComparison.OrdinalIgnoreCase))
                    {
                        desc = (await sub.ReadElementContentAsStringAsync().ConfigureAwait(false)).Trim();
                    }
                }

                if (string.IsNullOrWhiteSpace(title))
                {
                    continue;
                }

                var dto = new EpgProgramDto(title, desc, start, stop);
                var keys = channelIdToNames.TryGetValue(chId, out var mapped) ? mapped : [NormalizeChannelKey(chId)];
                foreach (var key in keys)
                {
                    if (string.IsNullOrEmpty(key)) continue;
                    if (!byName.TryGetValue(key, out var list))
                    {
                        list = [];
                        byName[key] = list;
                    }

                    if (list.Count < 24)
                    {
                        list.Add(dto);
                    }
                }

                programCount++;
            }
        }

        return programCount;
    }

    public static string NormalizeChannelKey(string raw)
    {
        var cleaned = M3uCategoryService.NormalizeName(raw).ToLowerInvariant();
        // Strip leading 2-3 letter country prefix like "uk:", "us|", "de -"
        if (cleaned.Length > 4)
        {
            var sep = cleaned.IndexOfAny([':', '|']);
            if (sep is 2 or 3 && cleaned[..sep].All(char.IsLetter))
            {
                cleaned = cleaned[(sep + 1)..].Trim();
            }
        }

        // Strip common quality/tag suffixes repeatedly (e.g. "FHD HEVC", "HD 50FPS")
        string[] suffixes = [" fhd", " uhd", " 4k", " hd", " sd", " hevc", " raw", " h265", " 50fps", " 60fps", " vip", " backup"];
        var changed = true;
        while (changed)
        {
            changed = false;
            foreach (var suffix in suffixes)
            {
                if (cleaned.EndsWith(suffix, StringComparison.Ordinal))
                {
                    cleaned = cleaned[..^suffix.Length].Trim();
                    changed = true;
                }
            }
        }

        return cleaned;
    }

    private static bool TryParseXmltvDate(string? raw, out DateTimeOffset result)
    {
        result = default;
        if (string.IsNullOrWhiteSpace(raw)) return false;
        var s = raw.Trim();
        string[] formats =
        [
            "yyyyMMddHHmmss zzz",
            "yyyyMMddHHmmss zz",
            "yyyyMMddHHmmss",
            "yyyyMMddHHmm zzz",
            "yyyyMMddHHmm"
        ];
        if (DateTimeOffset.TryParseExact(s, formats, CultureInfo.InvariantCulture, DateTimeStyles.AssumeUniversal, out result))
        {
            return true;
        }

        return DateTimeOffset.TryParse(s, CultureInfo.InvariantCulture, DateTimeStyles.AssumeUniversal, out result);
    }
}
