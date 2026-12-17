// ReSharper disable ClassNeverInstantiated.Global
// ReSharper disable NotAccessedPositionalProperty.Global

namespace Habla.Api.Models;

public sealed record LanguageCheckRequest(
    string Text,
    string? UiLang = null);

public sealed record LanguageCheckModelOutput(
    string Status,
    string DetectedDirection,
    string CorrectedSpanish,
    string Translation,
    string Note,
    string? ExampleEs,
    string? ExampleTranslation);

public sealed record LanguageCheckResponse(
    string Status,
    string DetectedDirection,
    string CorrectedSpanish,
    string Translation,
    string Note,
    string? ExampleEs,
    string? ExampleTranslation,
    bool Cached);
