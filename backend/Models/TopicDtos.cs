namespace Habla.Api.Models;

// DTOs for study topics and sanitized Spanish-Polish vocabulary pairs.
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
