using System.Security.Claims;
using Habla.Api.Configuration;
using Habla.Api.Models;
using Habla.Api.Services;
using Habla.Api.Services.Interfaces;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.Options;

namespace Habla.Api.Endpoints;

// Minimal API endpoints for Owner Vault cookie authentication and Sandbox quota inspection.
public static class AuthEndpoints
{
    public const string OwnerPolicyName = "OwnerOnly";
    public const string SandboxBurstPolicyName = "sandbox-burst";

    public static IEndpointRouteBuilder MapAuthEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/auth");

        group.MapGet("/me", async (
            HttpContext httpContext,
            IQuotaService quotaService,
            IOptions<SandboxOptions> sandboxOptions,
            CancellationToken ct) =>
        {
            var isOwner = httpContext.User.IsOwner();
            if (isOwner)
            {
                var maxTurns = sandboxOptions.Value.MaxTurnsPerIpDaily;
                return Results.Ok(new AuthMeResponse(
                    IsOwner: true,
                    SandboxRemainingTurns: maxTurns,
                    SandboxMaxTurns: maxTurns,
                    SandboxAvailable: true));
            }

            var clientIp = ClientIpResolver.GetClientIp(httpContext);
            var status = await quotaService.GetSandboxStatusAsync(clientIp, ct);

            return Results.Ok(new AuthMeResponse(
                IsOwner: false,
                SandboxRemainingTurns: status.RemainingTurns,
                SandboxMaxTurns: status.MaxTurnsPerDay,
                SandboxAvailable: status.IsSandboxAvailable));
        });

        group.MapPost("/login", async (
            LoginRequest request,
            HttpContext httpContext,
            IOptions<AuthOptions> authOptions,
            IPasswordHasher<object> passwordHasher) =>
        {
            var configuredHash = authOptions.Value.OwnerPasswordHash;
            if (string.IsNullOrWhiteSpace(configuredHash))
            {
                return Results.Json(
                    new { error = "Owner authentication is not configured." },
                    statusCode: StatusCodes.Status503ServiceUnavailable);
            }

            if (string.IsNullOrEmpty(request.Password))
            {
                return Results.Json(
                    new { error = "Invalid password." },
                    statusCode: StatusCodes.Status401Unauthorized);
            }

            PasswordVerificationResult result;
            try
            {
                result = passwordHasher.VerifyHashedPassword(new object(), configuredHash, request.Password);
            }
            catch (FormatException)
            {
                return Results.Json(
                    new { error = "Owner password hash configuration is invalid." },
                    statusCode: StatusCodes.Status503ServiceUnavailable);
            }

            if (result is not (PasswordVerificationResult.Success or PasswordVerificationResult.SuccessRehashNeeded))
            {
                return Results.Json(
                    new { error = "Invalid password." },
                    statusCode: StatusCodes.Status401Unauthorized);
            }

            var claims = new[]
            {
                new Claim(ClaimTypes.Name, "owner"),
                new Claim(ClientIpResolver.OwnerClaimType, ClientIpResolver.OwnerClaimValue)
            };

            var identity = new ClaimsIdentity(claims, CookieAuthenticationDefaults.AuthenticationScheme);
            var principal = new ClaimsPrincipal(identity);

            await httpContext.SignInAsync(
                CookieAuthenticationDefaults.AuthenticationScheme,
                principal,
                new AuthenticationProperties
                {
                    IsPersistent = true,
                    AllowRefresh = true
                });

            return Results.Ok(new AuthActionResponse(IsOwner: true));
        }).RequireRateLimiting(SandboxBurstPolicyName);

        group.MapPost("/logout", async (HttpContext httpContext) =>
        {
            await httpContext.SignOutAsync(CookieAuthenticationDefaults.AuthenticationScheme);
            return Results.Ok(new AuthActionResponse(IsOwner: false));
        }).RequireAuthorization(OwnerPolicyName);

        return app;
    }
}
