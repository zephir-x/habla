namespace Habla.Api.Data.Entities;

// Individual user or assistant turn recorded within an owner practice session.
public sealed class Message
{
    public int Id { get; init; }
    public Guid SessionId { get; init; }
    public string Role { get; init; } = string.Empty;
    public string Transcript { get; init; } = string.Empty;
    public string? AuditJson { get; init; }
    public DateTime CreatedAt { get; init; } = DateTime.UtcNow;

    public Session Session { get; init; } = null!;
}
