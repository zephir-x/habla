// DTOs serialized/deserialized via System.Text.Json and ASP.NET Core Minimal APIs.
// ReSharper disable ClassNeverInstantiated.Global
// ReSharper disable NotAccessedPositionalProperty.Global

namespace Habla.Api.Models;

// DTOs for Owner Vault authentication and Sandbox quota status.
public sealed record LoginRequest(string Password);

public sealed record AuthMeResponse(
    bool IsOwner,
    int SandboxRemainingTurns,
    int SandboxMaxTurns,
    bool SandboxAvailable);

public sealed record AuthActionResponse(bool IsOwner);
