// DTOs serialized/deserialized via System.Text.Json for Gemini structured outputs.
// ReSharper disable ClassNeverInstantiated.Global

namespace Habla.Api.Models;

// Selects Gemini model tier and thinking budget based on pipeline task.
public enum GeminiTaskProfile
{
    HeavyIngestion,
    HeavyPlanning,
    FastTurn,
    FastEvaluation
}

// Structured multimodal part sent inside a Gemini content turn.
public sealed class GeminiInputPart
{
    private static readonly string[] AllowedAudioMimeTypes =
    [
        "audio/webm",
        "audio/mp4",
        "audio/ogg",
        "audio/wav"
    ];

    private GeminiInputPart(string? text, string? mimeType, string? base64Data)
    {
        Text = text;
        MimeType = mimeType;
        Base64Data = base64Data;
    }

    public string? Text { get; }
    public string? MimeType { get; }
    public string? Base64Data { get; }

    public static GeminiInputPart FromText(string text)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(text);
        return new GeminiInputPart(text, null, null);
    }

    public static GeminiInputPart FromPdf(byte[] pdfBytes)
    {
        ArgumentNullException.ThrowIfNull(pdfBytes);
        return pdfBytes.Length == 0
            ? throw new ArgumentException("PDF payload cannot be empty.", nameof(pdfBytes))
            : new GeminiInputPart(null, "application/pdf", Convert.ToBase64String(pdfBytes));
    }

    public static GeminiInputPart FromAudio(byte[] audioBytes, string rawMimeType)
    {
        ArgumentNullException.ThrowIfNull(audioBytes);
        if (audioBytes.Length == 0)
        {
            throw new ArgumentException("Audio payload cannot be empty.", nameof(audioBytes));
        }

        var sanitizedMimeType = SanitizeAudioMimeType(rawMimeType);
        return new GeminiInputPart(null, sanitizedMimeType, Convert.ToBase64String(audioBytes));
    }

    private static string SanitizeAudioMimeType(string rawMimeType)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(rawMimeType);

        var semicolonIndex = rawMimeType.IndexOf(';');
        var baseMimeType = (semicolonIndex >= 0 ? rawMimeType[..semicolonIndex] : rawMimeType)
            .Trim()
            .ToLowerInvariant();

        if (!AllowedAudioMimeTypes.Contains(baseMimeType, StringComparer.OrdinalIgnoreCase))
        {
            throw new ArgumentException(
                $"Unsupported audio MIME type '{baseMimeType}'. Allowed: audio/webm, audio/mp4, audio/ogg, audio/wav.",
                nameof(rawMimeType));
        }

        return baseMimeType;
    }
}

// Represents a single conversation turn in Gemini contents payload.
public sealed record GeminiContentTurn(string Role, IReadOnlyList<GeminiInputPart> Parts);

// Structured output contract for Pipeline A PDF ingestion and sanitization.
public sealed record PdfIngestionResultDto(
    string DetectedLevel,
    List<string> GrammarStructures,
    List<IngestedTopicDto> Topics);

public sealed record IngestedTopicDto(
    string Title,
    List<string> GrammarFocus,
    List<VocabularyItemDto> Vocabulary);
