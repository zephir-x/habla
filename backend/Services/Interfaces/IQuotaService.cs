namespace Habla.Api.Services.Interfaces;

// Snapshot of Sandbox availability for a given client IP on the current UTC day.
public sealed record SandboxQuotaStatus
{
    public required int RemainingTurns { get; init; }
    public required int MaxTurnsPerDay { get; init; }
    public required bool IsSandboxAvailable { get; init; }
}

// Tracks daily Sandbox per-IP turn caps, global Sandbox TTS limits, and LLM call counts.
public interface IQuotaService
{
    Task<SandboxQuotaStatus> GetSandboxStatusAsync(string clientIp, CancellationToken ct = default);
    Task<bool> TryConsumeSandboxTurnAsync(string clientIp, CancellationToken ct = default);
    Task<bool> IsSandboxTtsAvailableAsync(CancellationToken ct = default);
    Task RecordTtsUsageAsync(int charCount, bool isOwner, CancellationToken ct = default);
    Task RecordGeminiCallAsync(CancellationToken ct = default);
}
