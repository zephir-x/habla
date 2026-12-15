namespace Habla.Api.Data.Entities;

// Persistent Roleplay or VoiceDrill practice session (Owner Vault only).
public sealed class Session
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string Mode { get; set; } = string.Empty;
    public int TopicId { get; set; }
    public string ScenarioJson { get; set; } = "{}";
    public string Status { get; set; } = "Active";
    public string? SummaryJson { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public Topic Topic { get; set; } = null!;
    public ICollection<Message> Messages { get; set; } = new List<Message>();
}
