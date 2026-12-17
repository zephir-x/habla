using Habla.Api.Models;
using Habla.Api.Services;
using Habla.Api.Services.Interfaces;
using Microsoft.Extensions.Caching.Memory;

namespace Habla.Api.Endpoints;

// Minimal API endpoint for cached normal/slow European Spanish TTS replay.
public static class TtsEndpoints
{
    private const int MaxOwnerReplayTextLength = 300;
    private const int MaxSandboxReplayTextLength = 220;
    private static readonly TimeSpan ReplayCacheSlidingExpiration = TimeSpan.FromHours(6);
    private static readonly TimeSpan ReplayCacheAbsoluteExpiration = TimeSpan.FromHours(24);

    public static IEndpointRouteBuilder MapTtsEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/tts");

        group.MapPost("/replay", async (
            TtsReplayRequest request,
            HttpContext httpContext,
            ITtsService ttsService,
            IQuotaService quotaService,
            IMemoryCache memoryCache,
            CancellationToken ct) =>
        {
            var isOwner = httpContext.User.IsOwner();
            var maxLength = isOwner ? MaxOwnerReplayTextLength : MaxSandboxReplayTextLength;
            var trimmedText = request.Text.Trim();
            if (trimmedText.Length == 0)
            {
                return Results.BadRequest(new { error = "Text is required." });
            }

            if (trimmedText.Length > maxLength)
            {
                return Results.BadRequest(new
                {
                    error = $"Replay text exceeds the {maxLength}-character maximum limit."
                });
            }

            var speedKey = request.Slow ? "slow" : "normal";
            var cacheKey = $"tts-replay:{speedKey}:{trimmedText}";

            if (memoryCache.TryGetValue(cacheKey, out string? cachedAudio)
                && !string.IsNullOrEmpty(cachedAudio))
            {
                return Results.Ok(new TtsReplayResponse(cachedAudio, Cached: true));
            }

            if (!isOwner && !await quotaService.IsSandboxTtsAvailableAsync(ct))
            {
                return Results.Json(
                    new { error = "Daily Sandbox TTS quota has been reached. Try again after midnight UTC." },
                    statusCode: StatusCodes.Status429TooManyRequests);
            }

            var audioBytes = await ttsService.SynthesizeMp3Async(
                trimmedText,
                request.Slow,
                isOwner,
                ct);
            var audioBase64 = Convert.ToBase64String(audioBytes);

            memoryCache.Set(
                cacheKey,
                audioBase64,
                new MemoryCacheEntryOptions
                {
                    SlidingExpiration = ReplayCacheSlidingExpiration,
                    AbsoluteExpirationRelativeToNow = ReplayCacheAbsoluteExpiration
                });

            return Results.Ok(new TtsReplayResponse(audioBase64, Cached: false));
        }).RequireRateLimiting(AuthEndpoints.SandboxBurstPolicyName);

        return app;
    }
}
