namespace Habla.Api.Data.Entities;

// Recurring linguistic mistake tracked for adaptive owner practice.
public sealed class WeakSpot
{
    public int Id { get; init; }
    public string Category { get; init; } = string.Empty;
    public string UserMistake { get; set; } = string.Empty;
    public string CorrectForm { get; init; } = string.Empty;
    public string ShortRulePl { get; set; } = string.Empty;
    public int ErrorCount { get; set; } = 1;
    public int CorrectStreak { get; set; }
    public bool Mastered { get; set; }
    public DateTime LastSeenAt { get; set; } = DateTime.UtcNow;
}
