using System.Text.Json;
using Habla.Api.Data;
using Habla.Api.Models;
using Habla.Api.Services;
using Habla.Api.Services.Interfaces;
using Microsoft.EntityFrameworkCore;

namespace Habla.Api.Endpoints;

// Minimal API endpoints for listing, asynchronously importing, and deleting curriculum topics.
public static class TopicEndpoints
{
    private const long MaxPdfBytes = 15 * 1024 * 1024;
    private static readonly byte[] PdfMagicHeader = [.. "%PDF-"u8];
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    public static IEndpointRouteBuilder MapTopicEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/topics");

        group.MapGet("/", async (string? lang, HttpContext httpContext, AppDbContext db, CancellationToken ct) =>
        {
            var isOwner = httpContext.User.IsOwner();
            var isEnglishSandbox = !isOwner && string.Equals(lang?.Trim(), "en", StringComparison.OrdinalIgnoreCase);

            var query = db.Topics.AsNoTracking();
            if (!isOwner)
            {
                query = query.Where(t => t.IsDemoSeed);
            }

            var topics = await query
                .OrderBy(t => t.IsDemoSeed)
                .ThenBy(t => t.Id)
                .ToListAsync(ct);

            var result = topics.Select(t =>
            {
                var dto = new TopicDto(
                    t.Id,
                    t.SourceName,
                    t.Level,
                    t.Title,
                    DeserializeList<string>(t.GrammarFocusJson),
                    DeserializeList<VocabularyItemDto>(t.VocabularyJson),
                    t.IsDemoSeed,
                    t.CreatedAt);
                return DemoSeeder.LocalizeDemoTopic(dto, isEnglishSandbox);
            }).ToList();

            return Results.Ok(result);
        });

        group.MapPost("/import", async (
            HttpRequest request,
            IPdfIngestionService ingestionService,
            CancellationToken ct) =>
        {
            if (!request.HasFormContentType)
            {
                return Results.BadRequest(new { error = "Expected multipart/form-data request." });
            }

            var form = await request.ReadFormAsync(ct);
            var file = form.Files.GetFile("file") ?? (form.Files.Count > 0 ? form.Files[0] : null);
            if (file is null || file.Length == 0)
            {
                return Results.BadRequest(new { error = "PDF file is required." });
            }

            if (file.Length > MaxPdfBytes)
            {
                return Results.BadRequest(new { error = "PDF file exceeds the 15 MB maximum size limit." });
            }

            var isPdfMime = string.Equals(file.ContentType, "application/pdf", StringComparison.OrdinalIgnoreCase);
            var isPdfExtension = file.FileName.EndsWith(".pdf", StringComparison.OrdinalIgnoreCase);
            if (!isPdfMime && !isPdfExtension)
            {
                return Results.BadRequest(new { error = "Only PDF files are supported." });
            }

            await using var memoryStream = new MemoryStream((int)file.Length);
            await file.CopyToAsync(memoryStream, ct);
            var pdfBytes = memoryStream.ToArray();

            if (!HasPdfSignature(pdfBytes))
            {
                return Results.BadRequest(new { error = "Uploaded file is not a valid PDF document." });
            }

            var sourceName = Path.GetFileName(file.FileName);
            if (string.IsNullOrWhiteSpace(sourceName))
            {
                sourceName = "uploaded-notes.pdf";
            }

            var jobId = ingestionService.StartImportJob(pdfBytes, sourceName);
            return Results.Accepted($"/api/topics/import/{jobId}", new PdfImportAcceptedResponse(jobId));
        })
        .RequireAuthorization(AuthEndpoints.OwnerPolicyName)
        .DisableAntiforgery();

        group.MapGet("/import/{jobId:guid}", (
            Guid jobId,
            IPdfIngestionService ingestionService) =>
        {
            var status = ingestionService.GetJobStatus(jobId);
            return status is not null
                ? Results.Ok(status)
                : Results.NotFound(new { error = "Import job not found." });
        })
        .RequireAuthorization(AuthEndpoints.OwnerPolicyName);

        group.MapDelete("/by-source", async (
            string? sourceName,
            AppDbContext db,
            IPdfIngestionService ingestionService,
            CancellationToken ct) =>
        {
            var trimmedSource = sourceName?.Trim();
            if (string.IsNullOrWhiteSpace(trimmedSource))
            {
                return Results.BadRequest(new { error = "Source file name is required." });
            }

            var matchingTopics = await db.Topics
                .Where(t => !t.IsDemoSeed && t.SourceName == trimmedSource)
                .ToListAsync(ct);

            if (matchingTopics.Count == 0)
            {
                return Results.NotFound(new { error = "No owner topics found for the specified source file." });
            }

            db.Topics.RemoveRange(matchingTopics);
            await db.SaveChangesAsync(ct);
            await ingestionService.RecalculateLearnerProfileAsync(db, ct);

            return Results.Ok(new DeleteTopicsBySourceResponse(trimmedSource, matchingTopics.Count));
        })
        .RequireAuthorization(AuthEndpoints.OwnerPolicyName);

        group.MapDelete("/{id:int}", async (
            int id,
            AppDbContext db,
            IPdfIngestionService ingestionService,
            CancellationToken ct) =>
        {
            var topic = await db.Topics.FirstOrDefaultAsync(t => t.Id == id, ct);
            if (topic is null)
            {
                return Results.NotFound(new { error = "Topic not found." });
            }

            if (topic.IsDemoSeed)
            {
                return Results.BadRequest(new { error = "Demo seed topics cannot be deleted." });
            }

            db.Topics.Remove(topic);
            await db.SaveChangesAsync(ct);
            await ingestionService.RecalculateLearnerProfileAsync(db, ct);

            return Results.NoContent();
        })
        .RequireAuthorization(AuthEndpoints.OwnerPolicyName);

        return app;
    }

    private static bool HasPdfSignature(ReadOnlySpan<byte> data)
    {
        return data.Length >= PdfMagicHeader.Length
            && data[..PdfMagicHeader.Length].SequenceEqual(PdfMagicHeader);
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
