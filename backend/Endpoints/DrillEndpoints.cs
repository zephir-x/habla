using Habla.Api.Models;
using Habla.Api.Services;
using Habla.Api.Services.Interfaces;

namespace Habla.Api.Endpoints;

// Minimal API endpoints for Voice Drill batch generation and spoken Spanish evaluation.
public static class DrillEndpoints
{
    private const long MaxAudioBytes = 10 * 1024 * 1024;

    public static IEndpointRouteBuilder MapDrillEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/drill");

        group.MapPost("/start", async (
            DrillStartRequest? request,
            HttpContext httpContext,
            ISessionService sessionService,
            CancellationToken ct) =>
        {
            var isOwner = httpContext.User.IsOwner();
            var clientIp = ClientIpResolver.GetClientIp(httpContext);

            try
            {
                var response = await sessionService.StartDrillAsync(
                    request ?? new DrillStartRequest(),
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

        group.MapPost("/evaluate", async (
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

            var polishPrompt = form["polishPrompt"].FirstOrDefault() ?? string.Empty;
            var referenceSpanish = form["referenceSpanish"].FirstOrDefault() ?? string.Empty;

            int? targetWeakSpotId = null;
            var rawWeakSpotId = form["targetWeakSpotId"].FirstOrDefault();
            if (!string.IsNullOrWhiteSpace(rawWeakSpotId))
            {
                if (!int.TryParse(rawWeakSpotId, out var parsedId))
                {
                    return Results.BadRequest(new { error = "Invalid targetWeakSpotId format." });
                }

                targetWeakSpotId = parsedId;
            }

            Guid? sessionId = null;
            var rawSessionId = form["sessionId"].FirstOrDefault();
            if (!string.IsNullOrWhiteSpace(rawSessionId))
            {
                if (!Guid.TryParse(rawSessionId, out var parsedSessionId))
                {
                    return Results.BadRequest(new { error = "Invalid sessionId format." });
                }

                sessionId = parsedSessionId;
            }

            var isLastItem = bool.TryParse(form["isLastItem"].FirstOrDefault(), out var parsedIsLast) && parsedIsLast;

            await using var memoryStream = new MemoryStream((int)audioFile.Length);
            await audioFile.CopyToAsync(memoryStream, ct);

            var rawMimeType = form["mimeType"].FirstOrDefault();
            if (string.IsNullOrWhiteSpace(rawMimeType))
            {
                rawMimeType = RoleplayEndpoints.ResolveAudioMimeType(audioFile);
            }

            var uiLang = form["uiLang"].FirstOrDefault();
            var isOwner = httpContext.User.IsOwner();
            var clientIp = ClientIpResolver.GetClientIp(httpContext);

            try
            {
                var input = new DrillEvaluateInput(
                    memoryStream.ToArray(),
                    rawMimeType,
                    polishPrompt,
                    referenceSpanish,
                    targetWeakSpotId,
                    sessionId,
                    isLastItem,
                    uiLang);
                var response = await sessionService.EvaluateDrillAsync(input, isOwner, clientIp, ct);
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
            DrillFinishRequest? request,
            HttpContext httpContext,
            ISessionService sessionService,
            CancellationToken ct) =>
        {
            var isOwner = httpContext.User.IsOwner();
            try
            {
                var summary = await sessionService.FinishDrillAsync(
                    request ?? new DrillFinishRequest(),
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
}
