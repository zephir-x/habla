namespace Habla.Api.Data.Entities;

// Persistent Roleplay or VoiceDrill practice session (Owner Vault only).
public sealed class Session
{
    public Guid Id { get; init; } = Guid.NewGuid();
    public string Mode { get; init; } = string.Empty;
    public int TopicId { get; init; }
    public string ScenarioJson { get; set; } = "{}";
    public string Status { get; set; } = "Active";
    public string? SummaryJson { get; set; }
    public DateTime CreatedAt { get; init; } = DateTime.UtcNow;

    public Topic Topic { get; init; } = null!;
    public ICollection<Message> Messages { get; } = [];
}
