using System.Text.Json;
using Habla.Api.Models;
using Habla.Api.Services;
using Habla.Api.Services.Interfaces;

namespace Habla.Api.Endpoints;

// Minimal API endpoints for Roleplay scenario initialization, spoken turns, and end-of-session reports.
public static class RoleplayEndpoints
{
    private const long MaxAudioBytes = 10 * 1024 * 1024;
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web)
    {
        PropertyNameCaseInsensitive = true
    };

    public static IEndpointRouteBuilder MapRoleplayEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/roleplay");

        group.MapPost("/start", async (
            RoleplayStartRequest? request,
            HttpContext httpContext,
            ISessionService sessionService,
            CancellationToken ct) =>
        {
            var isOwner = httpContext.User.IsOwner();
            var clientIp = ClientIpResolver.GetClientIp(httpContext);

            try
            {
                var response = await sessionService.StartRoleplayAsync(
                    request ?? new RoleplayStartRequest(),
                    isOwner,
                    clientIp,
                    ct);
                return Results.Ok(response);
            }
            catch (ServiceOperationException ex)
            {
                return Results.Json(new { error = ex.Message }, statusCode: ex.StatusCode);
            }
        }).RequireRateLimiting(AuthEndpoints.SandboxBurstPolicyName);

        group.MapPost("/turn", async (
            HttpContext httpContext,
            ISessionService sessionService,
            CancellationToken ct) =>
        {
            if (!httpContext.Request.HasFormContentType)
            {
                return Results.BadRequest(new { error = "Expected multipart/form-data request." });
            }

            var form = await httpContext.Request.ReadFormAsync(ct);
            var audioFile = form.Files.GetFile("audio") ?? (form.Files.Count > 0 ? form.Files[0] : null);
            if (audioFile is null || audioFile.Length == 0)
            {
                return Results.BadRequest(new { error = "Audio file is required." });
            }

            if (audioFile.Length > MaxAudioBytes)
            {
                return Results.BadRequest(new { error = "Audio file exceeds the 10 MB size limit." });
            }

            await using var memoryStream = new MemoryStream((int)audioFile.Length);
            await audioFile.CopyToAsync(memoryStream, ct);

            var rawMimeType = form["mimeType"].FirstOrDefault();
            if (string.IsNullOrWhiteSpace(rawMimeType))
            {
                rawMimeType = ResolveAudioMimeType(audioFile);
            }

            Guid? sessionId = null;
            var rawSessionId = form["sessionId"].FirstOrDefault();
            if (!string.IsNullOrWhiteSpace(rawSessionId))
            {
                if (!Guid.TryParse(rawSessionId, out var parsedId))
                {
                    return Results.BadRequest(new { error = "Invalid sessionId format." });
                }

                sessionId = parsedId;
            }

            SandboxRoleplayStateDto? sandboxState = null;
            var rawSandboxState = form["sandboxState"].FirstOrDefault();
            if (!string.IsNullOrWhiteSpace(rawSandboxState))
            {
                try
                {
                    sandboxState = JsonSerializer.Deserialize<SandboxRoleplayStateDto>(rawSandboxState, JsonOptions);
                }
                catch (JsonException)
                {
                    return Results.BadRequest(new { error = "Invalid sandboxState JSON payload." });
                }
            }

            var uiLang = form["uiLang"].FirstOrDefault();
            var isOwner = httpContext.User.IsOwner();
            var clientIp = ClientIpResolver.GetClientIp(httpContext);

            try
            {
                var turnInput = new RoleplayTurnInput(
                    memoryStream.ToArray(),
                    rawMimeType,
                    sessionId,
                    sandboxState,
                    uiLang);
                var response = await sessionService.ProcessRoleplayTurnAsync(turnInput, isOwner, clientIp, ct);
                return Results.Ok(response);
            }
            catch (ServiceOperationException ex)
            {
                return Results.Json(new { error = ex.Message }, statusCode: ex.StatusCode);
            }
        })
        .RequireRateLimiting(AuthEndpoints.SandboxBurstPolicyName)
        .DisableAntiforgery();

        group.MapPost("/finish", async (
            RoleplayFinishRequest? request,
            HttpContext httpContext,
            ISessionService sessionService,
            CancellationToken ct) =>
        {
            var isOwner = httpContext.User.IsOwner();
            try
            {
                var summary = await sessionService.FinishRoleplayAsync(
                    request ?? new RoleplayFinishRequest(),
                    isOwner,
                    ct);
                return Results.Ok(summary);
            }
            catch (ServiceOperationException ex)
            {
                return Results.Json(new { error = ex.Message }, statusCode: ex.StatusCode);
            }
        });

        return app;
    }

    internal static string ResolveAudioMimeType(IFormFile audioFile)
    {
        if (!string.IsNullOrWhiteSpace(audioFile.ContentType)
            && !string.Equals(audioFile.ContentType, "application/octet-stream", StringComparison.OrdinalIgnoreCase))
        {
            return audioFile.ContentType;
        }

        return Path.GetExtension(audioFile.FileName).ToLowerInvariant() switch
        {
            ".wav" => "audio/wav",
            ".mp4" or ".m4a" => "audio/mp4",
            ".ogg" => "audio/ogg",
            _ => "audio/webm"
        };
    }
}
