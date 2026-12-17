// DTOs serialized/deserialized via System.Text.Json and ASP.NET Core Minimal APIs.
// ReSharper disable NotAccessedPositionalProperty.Global

namespace Habla.Api.Models;

// DTOs for study topics, vocabulary pairs, source-group deletion, and asynchronous PDF import job status.
public sealed record VocabularyItemDto(string Es, string Pl);

public sealed record TopicDto(
    int Id,
    string SourceName,
    string Level,
    string Title,
    IReadOnlyList<string> GrammarFocus,
    IReadOnlyList<VocabularyItemDto> Vocabulary,
    bool IsDemoSeed,
    DateTime CreatedAt);

public sealed record PdfImportAcceptedResponse(Guid JobId);

public sealed record PdfImportJobStatusDto(
    Guid JobId,
    string Status,
    string Phase,
    int ProcessedChunks,
    int TotalChunks,
    int ImportedTopicsCount,
    int SkippedTopicsCount,
    string? CurrentItem,
    string? StatusMessage,
    string? Error);

public sealed record DeleteTopicsBySourceResponse(string SourceName, int DeletedCount);
