using System.Text.Json;
using Habla.Api.Models;

namespace Habla.Api.Services.Interfaces;

// Multimodal Google Gemini REST client with dual-model routing and strict Structured Outputs.
public interface IGeminiService
{
    Task<TResponse> GenerateStructuredAsync<TResponse>(
        GeminiTaskProfile profile,
        string systemInstruction,
        IReadOnlyList<GeminiContentTurn> contents,
        JsonElement responseSchema,
        CancellationToken ct = default);
}
