namespace Habla.Api.Data.Entities;

// Singleton learner profile (Id = 1) aggregating allowed grammar structures from owner PDFs.
public sealed class LearnerProfile
{
    public int Id { get; init; } = 1;
    public string MaxLevel { get; set; } = "A2";
    public string AllowedGrammarJson { get; set; } = "[]";
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
}
