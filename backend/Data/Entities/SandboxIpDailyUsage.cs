namespace Habla.Api.Data.Entities;

// Operational daily Sandbox turn counter partitioned by resolved client IP and UTC date.
public sealed class SandboxIpDailyUsage
{
    public string DateUtc { get; init; } = string.Empty;
    public string ClientIp { get; init; } = string.Empty;
    public int TurnsUsed { get; set; }
}
