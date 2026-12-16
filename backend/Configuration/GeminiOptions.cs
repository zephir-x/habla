namespace Habla.Api.Configuration;

// Configuration options for Google Gemini dual-model routing.
public sealed class GeminiOptions
{
    public const string SectionName = "Gemini";

    public string ApiKey { get; init; } = string.Empty;
    public string FastModel { get; init; } = "gemini-3.5-flash-lite";
    public string FallbackFastModel { get; init; } = "gemini-3.1-flash-lite";
    public string HeavyModel { get; init; } = "gemini-4-hydrogen";
}
