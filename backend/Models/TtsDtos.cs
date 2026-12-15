namespace Habla.Api.Models;

// DTOs for on-demand cached Spanish TTS replay synthesis.
public sealed record TtsReplayRequest(
    string Text,
    string? Voice = null,
    bool Slow = true);

public sealed record TtsReplayResponse(
    string AudioBase64,
    bool Cached);
