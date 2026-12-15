namespace Habla.Api.Configuration;

// Configuration options for Public Sandbox safety limits.
public sealed class SandboxOptions
{
    public const string SectionName = "Sandbox";

    public int MaxTurnsPerIpDaily { get; init; } = 10;
    public int MaxDailyTtsChars { get; init; } = 15000;
    public int BurstPermitLimitPerMinute { get; init; } = 4;
}
