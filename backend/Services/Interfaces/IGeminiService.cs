using System.Text.Json;
using Habla.Api.Models;

namespace Habla.Api.Services.Interfaces;

// Multimodal Google Gemini REST client with task-profile routing and strict Structured Outputs.
public interface IGeminiService
{
    Task<TResponse> GenerateStructuredAsync<TResponse>(
        GeminiTaskProfile profile,
        string systemInstruction,
        IReadOnlyList<GeminiContentTurn> contents,
        JsonElement responseSchema,
        CancellationToken ct = default,
        Action<string>? onStatusUpdate = null);
}
