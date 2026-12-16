using Habla.Api.Models;

namespace Habla.Api.Services.Interfaces;

// Structured error thrown by domain services for clean HTTP status mapping in Minimal API endpoints.
public sealed class ServiceOperationException(int statusCode, string message) : Exception(message)
{
    public int StatusCode { get; } = statusCode;
}

// Input payload for a spoken Roleplay conversation turn.
public sealed record RoleplayTurnInput(
    byte[] AudioBytes,
    string RawMimeType,
    Guid? SessionId,
    SandboxRoleplayStateDto? SandboxState,
    string? UiLang = null);

// Input payload for a spoken Voice Drill translation evaluation.
public sealed record DrillEvaluateInput(
    byte[] AudioBytes,
    string RawMimeType,
    string PolishPrompt,
    string ReferenceSpanish,
    int? TargetWeakSpotId,
    Guid? SessionId = null,
    bool IsLastItem = false,
    string? UiLang = null);

// Orchestrates Roleplay and Voice Drill flows across Owner Vault (SQLite) and Public Sandbox (stateless).
public interface ISessionService
{
    Task<RoleplayStartResponse> StartRoleplayAsync(
        RoleplayStartRequest request,
        bool isOwner,
        string clientIp,
        CancellationToken ct = default);

    Task<RoleplayTurnResponse> ProcessRoleplayTurnAsync(
        RoleplayTurnInput input,
        bool isOwner,
        string clientIp,
        CancellationToken ct = default);

    Task<RoleplaySummaryDto> FinishRoleplayAsync(
        RoleplayFinishRequest request,
        bool isOwner,
        CancellationToken ct = default);

    Task<DrillStartResponse> StartDrillAsync(
        DrillStartRequest request,
        bool isOwner,
        string clientIp,
        CancellationToken ct = default);

    Task<DrillEvaluateResponse> EvaluateDrillAsync(
        DrillEvaluateInput input,
        bool isOwner,
        string clientIp,
        CancellationToken ct = default);

    Task<DrillSessionSummaryDto> FinishDrillAsync(
        DrillFinishRequest request,
        bool isOwner,
        CancellationToken ct = default);
}
