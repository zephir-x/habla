namespace Habla.Api.Data.Entities;

// Study topic representing either a pre-seeded demo module or an owner-imported syllabus section.
public sealed class Topic
{
    public int Id { get; set; }
    public string SourceName { get; set; } = string.Empty;
    public string Level { get; set; } = "A1";
    public string Title { get; set; } = string.Empty;
    public string GrammarFocusJson { get; set; } = "[]";
    public string VocabularyJson { get; set; } = "[]";
    public bool IsDemoSeed { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public ICollection<Session> Sessions { get; set; } = new List<Session>();
}
