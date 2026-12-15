namespace Habla.Api.Services.Interfaces;

// Snapshot of Sandbox availability for a given client IP on the current UTC day.
public sealed record SandboxQuotaStatus(
    int RemainingTurns,
    int MaxTurnsPerDay,
    bool IsTtsAvailable,
    bool IsSandboxAvailable);

// Tracks daily Sandbox per-IP turn caps, global Sandbox TTS limits, and LLM call counts.
public interface IQuotaService
{
    Task<SandboxQuotaStatus> GetSandboxStatusAsync(string clientIp, CancellationToken ct = default);
    Task<bool> TryConsumeSandboxTurnAsync(string clientIp, CancellationToken ct = default);
    Task<bool> IsSandboxTtsAvailableAsync(CancellationToken ct = default);
    Task RecordTtsUsageAsync(int charCount, bool isOwner, CancellationToken ct = default);
    Task RecordGeminiCallAsync(CancellationToken ct = default);
}
