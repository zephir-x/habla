namespace Habla.Api.Data.Entities;

// Operational daily usage counter for TTS character caps and LLM call observability.
public sealed class DailyUsageCounter
{
    public string DateUtc { get; init; } = string.Empty;
    public int SandboxTtsChars { get; set; }
    public int OwnerTtsChars { get; set; }
    public int GeminiCallsCount { get; set; }
}
