using Habla.Api.Data;
using Habla.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace Habla.Api.Endpoints;

// Owner-only Minimal API endpoints for inspecting and toggling mastery on tracked WeakSpots.
public static class WeakSpotEndpoints
{
    public static IEndpointRouteBuilder MapWeakSpotEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/weakspots")
            .RequireAuthorization(AuthEndpoints.OwnerPolicyName);

        group.MapGet("/", async (AppDbContext db, CancellationToken ct) =>
        {
            var weakSpots = await db.WeakSpots
                .AsNoTracking()
                .OrderBy(w => w.Mastered)
                .ThenByDescending(w => w.ErrorCount)
                .ThenByDescending(w => w.LastSeenAt)
                .Select(w => new WeakSpotDto(
                    w.Id,
                    w.Category,
                    w.UserMistake,
                    w.CorrectForm,
                    w.ShortRulePl,
                    w.ErrorCount,
                    w.CorrectStreak,
                    w.Mastered,
                    w.LastSeenAt))
                .ToListAsync(ct);

            return Results.Ok(weakSpots);
        });

        group.MapPatch("/{id:int}/master", async (
            int id,
            UpdateWeakSpotMasterRequest? request,
            AppDbContext db,
            CancellationToken ct) =>
        {
            var weakSpot = await db.WeakSpots.FirstOrDefaultAsync(w => w.Id == id, ct);
            if (weakSpot is null)
            {
                return Results.NotFound(new { error = "WeakSpot not found." });
            }

            var targetMastered = request?.Mastered ?? !weakSpot.Mastered;
            weakSpot.Mastered = targetMastered;
            if (!targetMastered)
            {
                weakSpot.CorrectStreak = 0;
            }

            weakSpot.LastSeenAt = DateTime.UtcNow;
            await db.SaveChangesAsync(ct);

            return Results.Ok(new WeakSpotDto(
                weakSpot.Id,
                weakSpot.Category,
                weakSpot.UserMistake,
                weakSpot.CorrectForm,
                weakSpot.ShortRulePl,
                weakSpot.ErrorCount,
                weakSpot.CorrectStreak,
                weakSpot.Mastered,
                weakSpot.LastSeenAt));
        });

        return app;
    }
}
