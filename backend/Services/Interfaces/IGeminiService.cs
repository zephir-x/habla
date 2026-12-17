using System.Text.Json;
using Habla.Api.Models;

namespace Habla.Api.Services.Interfaces;

// Multimodal Google Gemini REST client with task-profile routing, SSE streaming, fast failover, and strict Structured Outputs.
public interface IGeminiService
{
    Task<TResponse> GenerateStructuredAsync<TResponse>(
        GeminiTaskProfile profile,
        string systemInstruction,
        IReadOnlyList<GeminiContentTurn> contents,
        JsonElement responseSchema,
        Action<string>? onStatusUpdate = null,
        CancellationToken ct = default);

    Task<TResponse> GenerateStructuredStreamingAsync<TResponse>(
        GeminiTaskProfile profile,
        string systemInstruction,
        IReadOnlyList<GeminiContentTurn> contents,
        JsonElement responseSchema,
        Action<string>? onPartialJsonUpdated = null,
        CancellationToken ct = default);
}
