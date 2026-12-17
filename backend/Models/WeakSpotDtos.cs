// DTOs serialized/deserialized via System.Text.Json and ASP.NET Core Minimal APIs.
// ReSharper disable ClassNeverInstantiated.Global
// ReSharper disable NotAccessedPositionalProperty.Global

namespace Habla.Api.Models;

// DTOs for Owner Vault WeakSpots inspection and mastery toggling.
public sealed record WeakSpotDto(
    int Id,
    string Category,
    string UserMistake,
    string CorrectForm,
    string ShortRulePl,
    int ErrorCount,
    int CorrectStreak,
    bool Mastered,
    DateTime LastSeenAt);

public sealed record UpdateWeakSpotMasterRequest(bool? Mastered = null);
