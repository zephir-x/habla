namespace Habla.Api.Configuration;

// Configuration options for persistent ASP.NET Core DataProtection key storage.
public sealed class DataProtectionStorageOptions
{
    public const string SectionName = "DataProtection";

    public string KeysPath { get; init; } = "/app/data/keys";
}
