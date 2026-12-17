namespace Habla.Api.Data.Entities;

// Study topic representing either a pre-seeded demo module or an owner-imported syllabus section.
public sealed class Topic
{
    public int Id { get; init; }
    public string SourceName { get; init; } = string.Empty;
    public string Level { get; set; } = "A1";
    public string Title { get; set; } = string.Empty;
    public string GrammarFocusJson { get; set; } = "[]";
    public string VocabularyJson { get; set; } = "[]";
    public bool IsDemoSeed { get; init; }
    public DateTime CreatedAt { get; init; } = DateTime.UtcNow;

    public ICollection<Session> Sessions { get; } = [];
}
