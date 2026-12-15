namespace Habla.Api.Configuration;

// Configuration options for Azure AI Speech REST synthesis.
public sealed class AzureSpeechOptions
{
    public const string SectionName = "AzureSpeech";

    public string Key { get; init; } = string.Empty;
    public string Region { get; init; } = "germanywestcentral";
}
