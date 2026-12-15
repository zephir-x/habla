using System.Collections;

namespace Habla.Api.Configuration;

// Loads root .env key-value pairs in local Development without overriding process env vars or container paths.
public static class DevelopmentDotEnvLoader
{
    private static readonly string[] SkippedContainerKeys =
    [
        "ASPNETCORE_ENVIRONMENT",
        "CONNECTIONSTRINGS__DEFAULT",
        "DATAPROTECTION__KEYSPATH"
    ];

    public static void AddDevelopmentDotEnv(this WebApplicationBuilder builder)
    {
        if (!builder.Environment.IsDevelopment())
        {
            return;
        }

        if (string.Equals(
                Environment.GetEnvironmentVariable("DOTNET_RUNNING_IN_CONTAINER"),
                "true",
                StringComparison.OrdinalIgnoreCase))
        {
            return;
        }

        var dotEnvPath = ResolveDotEnvPath(builder.Environment.ContentRootPath);
        if (dotEnvPath is null)
        {
            return;
        }

        var existingEnvKeys = GetExistingProcessEnvKeys();
        var values = ParseFile(dotEnvPath, existingEnvKeys);
        if (values.Count > 0)
        {
            builder.Configuration.AddInMemoryCollection(values);
        }
    }

    private static string? ResolveDotEnvPath(string contentRootPath)
    {
        var candidates = new[]
        {
            Path.Combine(contentRootPath, ".env"),
            Path.GetFullPath(Path.Combine(contentRootPath, "..", ".env"))
        };

        return candidates.FirstOrDefault(File.Exists);
    }

    private static HashSet<string> GetExistingProcessEnvKeys()
    {
        var keys = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (DictionaryEntry entry in Environment.GetEnvironmentVariables())
        {
            if (entry is { Key: string key, Value: string { Length: > 0 } })
            {
                keys.Add(key);
            }
        }

        return keys;
    }

    private static Dictionary<string, string?> ParseFile(string filePath, HashSet<string> existingEnvKeys)
    {
        var result = new Dictionary<string, string?>(StringComparer.OrdinalIgnoreCase);

        foreach (var rawLine in File.ReadLines(filePath))
        {
            var line = rawLine.Trim();
            if (line.Length == 0 || line.StartsWith('#'))
            {
                continue;
            }

            if (line.StartsWith("export ", StringComparison.Ordinal))
            {
                line = line["export ".Length..].TrimStart();
            }

            var separatorIndex = line.IndexOf('=');
            if (separatorIndex <= 0)
            {
                continue;
            }

            var rawKey = line[..separatorIndex].Trim();
            if (rawKey.Length == 0
                || SkippedContainerKeys.Contains(rawKey, StringComparer.OrdinalIgnoreCase)
                || existingEnvKeys.Contains(rawKey))
            {
                continue;
            }

            var rawValue = line[(separatorIndex + 1)..].Trim();
            var value = ParseValue(rawValue);
            var configKey = rawKey.Replace("__", ":", StringComparison.Ordinal);

            result[configKey] = value;
        }

        return result;
    }

    private static string ParseValue(string rawValue)
    {
        if (rawValue.Length >= 2)
        {
            var quote = rawValue[0];
            if (quote is '"' or '\'' && rawValue[^1] == quote)
            {
                return rawValue[1..^1];
            }
        }

        var commentIndex = rawValue.IndexOf(" #", StringComparison.Ordinal);
        if (commentIndex >= 0)
        {
            rawValue = rawValue[..commentIndex].TrimEnd();
        }

        return rawValue;
    }
}
