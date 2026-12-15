using System.Security.Claims;

namespace Habla.Api.Services;

// Resolves real client IPs behind Cloudflare and Nginx and checks Owner Vault claims.
public static class ClientIpResolver
{
    public const string OwnerClaimType = "isOwner";
    public const string OwnerClaimValue = "true";

    public static string GetClientIp(HttpContext context)
    {
        if (context.Request.Headers.TryGetValue("CF-Connecting-IP", out var cfHeader))
        {
            var raw = cfHeader.ToString();
            if (!string.IsNullOrWhiteSpace(raw))
            {
                var firstIp = raw.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
                    .FirstOrDefault();

                if (!string.IsNullOrWhiteSpace(firstIp))
                {
                    return firstIp.Length <= 64 ? firstIp : firstIp[..64];
                }
            }
        }

        var remoteIp = context.Connection.RemoteIpAddress;
        if (remoteIp is null)
        {
            return "unknown";
        }

        if (remoteIp.IsIPv4MappedToIPv6)
        {
            remoteIp = remoteIp.MapToIPv4();
        }

        return remoteIp.ToString();
    }

    public static bool IsOwner(this ClaimsPrincipal user)
    {
        return user.Identity?.IsAuthenticated == true
            && user.HasClaim(OwnerClaimType, OwnerClaimValue);
    }
}
