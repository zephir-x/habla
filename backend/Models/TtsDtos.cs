// DTOs serialized/deserialized via System.Text.Json and ASP.NET Core Minimal APIs.
// ReSharper disable ClassNeverInstantiated.Global
// ReSharper disable NotAccessedPositionalProperty.Global

namespace Habla.Api.Models;

// DTOs for on-demand cached Spanish TTS replay synthesis.
public sealed record TtsReplayRequest(
    string Text,
    bool Slow = true);

public sealed record TtsReplayResponse(
    string AudioBase64,
    bool Cached);
