namespace Habla.Api.Models;

// DTOs for Owner Vault authentication and Sandbox quota status.
public sealed record LoginRequest(string Password);

public sealed record AuthMeResponse(
    bool IsOwner,
    int SandboxRemainingTurns,
    bool SandboxAvailable);

public sealed record AuthActionResponse(bool IsOwner);
