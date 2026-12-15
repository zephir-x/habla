namespace Habla.Api.Data.Entities;

// Individual user or assistant turn recorded within an owner practice session.
public sealed class Message
{
    public int Id { get; set; }
    public Guid SessionId { get; set; }
    public string Role { get; set; } = string.Empty;
    public string Transcript { get; set; } = string.Empty;
    public string? AuditJson { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public Session Session { get; set; } = null!;
}
