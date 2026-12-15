using Habla.Api.Models;
using Habla.Api.Services;
using Habla.Api.Services.Interfaces;
using Microsoft.Extensions.Caching.Memory;

namespace Habla.Api.Endpoints;

// Minimal API endpoint for cached normal/slow European Spanish TTS replay.
public static class TtsEndpoints
{
    private const int MaxReplayTextLength = 300;
    private static readonly TimeSpan ReplayCacheSlidingExpiration = TimeSpan.FromMinutes(30);
    private static readonly TimeSpan ReplayCacheAbsoluteExpiration = TimeSpan.FromHours(2);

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
            var trimmedText = request.Text.Trim();
            switch (trimmedText.Length)
            {
                case 0:
                    return Results.BadRequest(new { error = "Text is required." });
                case > MaxReplayTextLength:
                    return Results.BadRequest(new
                    {
                        error = $"Replay text exceeds the {MaxReplayTextLength}-character maximum limit."
                    });
            }

            var voiceName = AzureTtsService.ResolveVoiceName(request.Voice);
            var speedKey = request.Slow ? "slow" : "normal";
            var cacheKey = $"tts-replay:{voiceName}:{speedKey}:{trimmedText}";

            if (memoryCache.TryGetValue(cacheKey, out string? cachedAudio)
                && !string.IsNullOrEmpty(cachedAudio))
            {
                return Results.Ok(new TtsReplayResponse(cachedAudio, Cached: true));
            }

            var isOwner = httpContext.User.IsOwner();
            if (!isOwner && !await quotaService.IsSandboxTtsAvailableAsync(ct))
            {
                return Results.Json(
                    new { error = "Daily Sandbox TTS quota has been reached. Try again after midnight UTC." },
                    statusCode: StatusCodes.Status429TooManyRequests);
            }

            var audioBytes = await ttsService.SynthesizeMp3Async(
                trimmedText,
                request.Voice,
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
