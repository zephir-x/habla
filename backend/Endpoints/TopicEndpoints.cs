using System.Text.Json;
using Habla.Api.Data;
using Habla.Api.Models;
using Habla.Api.Services;
using Microsoft.EntityFrameworkCore;

namespace Habla.Api.Endpoints;

// Minimal API endpoints for listing demo and owner-imported curriculum topics.
public static class TopicEndpoints
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    public static IEndpointRouteBuilder MapTopicEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/topics");

        group.MapGet("/", async (HttpContext httpContext, AppDbContext db, CancellationToken ct) =>
        {
            var isOwner = httpContext.User.IsOwner();

            var query = db.Topics.AsNoTracking();
            if (!isOwner)
            {
                query = query.Where(t => t.IsDemoSeed);
            }

            var topics = await query
                .OrderBy(t => t.IsDemoSeed)
                .ThenBy(t => t.Id)
                .ToListAsync(ct);

            var result = topics.Select(t => new TopicDto(
                t.Id,
                t.SourceName,
                t.Level,
                t.Title,
                DeserializeList<string>(t.GrammarFocusJson),
                DeserializeList<VocabularyItemDto>(t.VocabularyJson),
                t.IsDemoSeed,
                t.CreatedAt)).ToList();

            return Results.Ok(result);
        });

        return app;
    }

    private static List<T> DeserializeList<T>(string json)
    {
        if (string.IsNullOrWhiteSpace(json))
        {
            return [];
        }

        try
        {
            return JsonSerializer.Deserialize<List<T>>(json, JsonOptions) ?? [];
        }
        catch (JsonException)
        {
            return [];
        }
    }
}
