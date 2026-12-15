namespace Habla.Api.Configuration;

// Configuration options for Owner Vault authentication.
public sealed class AuthOptions
{
    public const string SectionName = "Auth";

    public string OwnerPasswordHash { get; init; } = string.Empty;
}
