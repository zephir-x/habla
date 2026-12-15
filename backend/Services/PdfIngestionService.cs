using System.Collections.Concurrent;
using System.Text.Json;
using Habla.Api.Data;
using Habla.Api.Data.Entities;
using Habla.Api.Models;
using Habla.Api.Services.Interfaces;
using Microsoft.EntityFrameworkCore;
using PdfSharp.Pdf;
using PdfSharp.Pdf.IO;

namespace Habla.Api.Services;

// Splits multi-page study PDFs via PDFsharp Core and runs chunked Gemini sanitization in the background.
public sealed class PdfIngestionService(
    IServiceScopeFactory scopeFactory,
    ILogger<PdfIngestionService> logger) : IPdfIngestionService
{
    private const int SingleChunkMaxPages = 20;
    private const int ChunkPageSize = 18;
    private static readonly TimeSpan ChunkDelay = TimeSpan.FromMilliseconds(5500);
    private static readonly TimeSpan CompletedJobRetention = TimeSpan.FromHours(2);

    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    private const string PdfSanitizerSystemPrompt =
        """
        You are a strict Spanish linguistics editor (DELE A1-B1 standard). Analyze the attached student study notes PDF. Extract each study topic, its grammar concepts, and key vocabulary/phrases.

        CRITICAL SANITIZATION RULE: The student notes contain typos, missing Spanish diacritics (á, é, í, ó, ú, ñ, ü), wrong gender articles (e.g. "el ciudad"), and flawed verb conjugations (e.g. "yo hable" for past tense). Extract ONLY the intended scope, and REWRITE every single Spanish word, article, and phrase in 100% grammatically and orthographically correct European Spanish (es-ES). Normalize all grammar structure names to canonical Spanish names (e.g. "Presente de Indicativo", "Pretérito Indefinido", "Pretérito Imperfecto", "Subjuntivo Presente"). Return valid JSON matching the schema.
        """;

    private readonly ConcurrentDictionary<Guid, PdfImportJobState> _jobs = new();

    public Guid StartImportJob(byte[] pdfBytes, string sourceName)
    {
        PruneExpiredJobs();

        var jobId = Guid.NewGuid();
        var state = new PdfImportJobState(jobId);
        _jobs[jobId] = state;

        _ = Task.Run(() => ProcessJobAsync(state, pdfBytes, sourceName));
        return jobId;
    }

    public PdfImportJobStatusDto? GetJobStatus(Guid jobId)
    {
        return _jobs.TryGetValue(jobId, out var state) ? state.ToDto() : null;
    }

    public async Task RecalculateLearnerProfileAsync(AppDbContext db, CancellationToken ct = default)
    {
        var ownerTopics = await db.Topics
            .AsNoTracking()
            .Where(t => !t.IsDemoSeed)
            .ToListAsync(ct);

        var sourceTopics = ownerTopics.Count > 0
            ? ownerTopics
            : await db.Topics.AsNoTracking().Where(t => t.IsDemoSeed).ToListAsync(ct);

        var grammarSet = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var orderedGrammar = new List<string>();
        var maxLevelRank = 0;
        var maxLevel = "A2";

        foreach (var topic in sourceTopics)
        {
            var rank = GetLevelRank(topic.Level);
            if (rank > maxLevelRank)
            {
                maxLevelRank = rank;
                maxLevel = NormalizeLevel(topic.Level);
            }

            orderedGrammar.AddRange(
                DeserializeStrings(topic.GrammarFocusJson)
                    .Select(grammar => grammar.Trim())
                    .Where(trimmed => trimmed.Length > 0 && grammarSet.Add(trimmed)));
        }

        var profile = await db.LearnerProfiles.FirstOrDefaultAsync(p => p.Id == 1, ct);
        if (profile is null)
        {
            profile = new LearnerProfile { Id = 1 };
            db.LearnerProfiles.Add(profile);
        }

        profile.MaxLevel = ownerTopics.Count > 0 ? maxLevel : "A2";
        profile.AllowedGrammarJson = JsonSerializer.Serialize(orderedGrammar, JsonOptions);
        profile.UpdatedAt = DateTime.UtcNow;

        await db.SaveChangesAsync(ct);
    }

    private async Task ProcessJobAsync(PdfImportJobState state, byte[] pdfBytes, string sourceName)
    {
        try
        {
            var chunks = SplitPdfIntoChunks(pdfBytes);
            if (chunks.Count == 0)
            {
                state.MarkFailed("Uploaded PDF contains no readable pages.");
                return;
            }

            state.MarkProcessing(chunks.Count);

            var mergedTopics = new Dictionary<string, MergedTopicAccumulator>(StringComparer.OrdinalIgnoreCase);
            var detectedMaxLevel = "A1";
            var detectedMaxLevelRank = 1;

            using var scope = scopeFactory.CreateScope();
            var geminiService = scope.ServiceProvider.GetRequiredService<IGeminiService>();
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();

            for (var index = 0; index < chunks.Count; index++)
            {
                if (index > 0)
                {
                    await Task.Delay(ChunkDelay);
                }

                var chunkPrompt =
                    $"Extract and linguistically sanitize all study topics, canonical Spanish grammar structures, and Spanish-Polish vocabulary pairs from chunk {index + 1} of {chunks.Count} of '{sourceName}'.";

                var result = await geminiService.GenerateStructuredAsync<PdfIngestionResultDto>(
                    GeminiTaskProfile.HeavyIngestion,
                    PdfSanitizerSystemPrompt,
                    [new GeminiContentTurn("user", [GeminiInputPart.FromText(chunkPrompt), GeminiInputPart.FromPdf(chunks[index])])],
                    GeminiSchemas.PdfIngestionSchema);

                var chunkLevel = NormalizeLevel(result.DetectedLevel);
                var chunkRank = GetLevelRank(chunkLevel);
                if (chunkRank > detectedMaxLevelRank)
                {
                    detectedMaxLevelRank = chunkRank;
                    detectedMaxLevel = chunkLevel;
                }

                var chunkGlobalGrammar = result.GrammarStructures
                    .Select(g => g.Trim())
                    .Where(g => g.Length > 0)
                    .ToList();

                foreach (var topic in result.Topics)
                {
                    var title = topic.Title.Trim();
                    if (title.Length == 0)
                    {
                        continue;
                    }

                    if (!mergedTopics.TryGetValue(title, out var accumulator))
                    {
                        accumulator = new MergedTopicAccumulator(title, chunkLevel);
                        mergedTopics[title] = accumulator;
                    }
                    else if (chunkRank > GetLevelRank(accumulator.Level))
                    {
                        accumulator.Level = chunkLevel;
                    }

                    accumulator.AddGrammar(topic.GrammarFocus);
                    if (topic.GrammarFocus.Count == 0 && chunkGlobalGrammar.Count > 0)
                    {
                        accumulator.AddGrammar(chunkGlobalGrammar);
                    }

                    accumulator.AddVocabulary(topic.Vocabulary);
                }

                state.IncrementProcessedChunks();
            }

            if (mergedTopics.Count == 0)
            {
                state.MarkFailed("No study topics could be extracted from the uploaded PDF.");
                return;
            }

            var now = DateTime.UtcNow;
            var entities = mergedTopics.Values.Select(t => new Topic
            {
                SourceName = sourceName,
                Level = string.IsNullOrWhiteSpace(t.Level) ? detectedMaxLevel : t.Level,
                Title = t.Title,
                GrammarFocusJson = JsonSerializer.Serialize(t.GrammarFocus, JsonOptions),
                VocabularyJson = JsonSerializer.Serialize(t.Vocabulary, JsonOptions),
                IsDemoSeed = false,
                CreatedAt = now
            }).ToList();

            db.Topics.AddRange(entities);
            await db.SaveChangesAsync();
            await RecalculateLearnerProfileAsync(db);

            state.MarkCompleted(entities.Count);
            if (logger.IsEnabled(LogLevel.Information))
            {
                logger.LogInformation(
                    "PDF import job {JobId} completed for {SourceName}: {TopicCount} topic(s) from {ChunkCount} chunk(s)",
                    state.JobId,
                    sourceName,
                    entities.Count,
                    chunks.Count);
            }
        }
        catch (Exception ex)
        {
            logger.LogError(ex, "PDF import job {JobId} failed for {SourceName}", state.JobId, sourceName);
            state.MarkFailed(ex.Message);
        }
    }

    private static List<byte[]> SplitPdfIntoChunks(byte[] pdfBytes)
    {
        using var inputStream = new MemoryStream(pdfBytes, writable: false);
        using var inputDocument = PdfReader.Open(inputStream, PdfDocumentOpenMode.Import);

        var pageCount = inputDocument.PageCount;
        switch (pageCount)
        {
            case 0:
                return [];
            case <= SingleChunkMaxPages:
                return [pdfBytes];
        }

        var chunks = new List<byte[]>();
        for (var startPage = 0; startPage < pageCount; startPage += ChunkPageSize)
        {
            var endPage = Math.Min(startPage + ChunkPageSize, pageCount);
            using var chunkDocument = new PdfDocument();
            for (var pageIndex = startPage; pageIndex < endPage; pageIndex++)
            {
                chunkDocument.AddPage(inputDocument.Pages[pageIndex]);
            }

            using var chunkStream = new MemoryStream();
            chunkDocument.Save(chunkStream, closeStream: false);
            chunks.Add(chunkStream.ToArray());
        }

        return chunks;
    }

    private void PruneExpiredJobs()
    {
        var cutoff = DateTime.UtcNow - CompletedJobRetention;
        foreach (var pair in _jobs)
        {
            if (pair.Value.FinishedAtUtc is { } finishedAt && finishedAt < cutoff)
            {
                _jobs.TryRemove(pair.Key, out _);
            }
        }
    }

    private static List<string> DeserializeStrings(string json)
    {
        if (string.IsNullOrWhiteSpace(json))
        {
            return [];
        }

        try
        {
            return JsonSerializer.Deserialize<List<string>>(json, JsonOptions) ?? [];
        }
        catch (JsonException)
        {
            return [];
        }
    }

    private static string NormalizeLevel(string? level)
    {
        return level?.Trim().ToUpperInvariant() switch
        {
            "A1" => "A1",
            "A2" => "A2",
            "B1" => "B1",
            _ => "A2"
        };
    }

    private static int GetLevelRank(string? level)
    {
        return NormalizeLevel(level) switch
        {
            "A1" => 1,
            "A2" => 2,
            "B1" => 3,
            _ => 2
        };
    }

    private sealed class MergedTopicAccumulator(string title, string level)
    {
        private readonly HashSet<string> _grammarSeen = new(StringComparer.OrdinalIgnoreCase);
        private readonly HashSet<string> _vocabSeen = new(StringComparer.OrdinalIgnoreCase);

        public string Title { get; } = title;
        public string Level { get; set; } = level;
        public List<string> GrammarFocus { get; } = [];
        public List<VocabularyItemDto> Vocabulary { get; } = [];

        public void AddGrammar(IEnumerable<string> items)
        {
            foreach (var item in items)
            {
                var trimmed = item.Trim();
                if (trimmed.Length > 0 && _grammarSeen.Add(trimmed))
                {
                    GrammarFocus.Add(trimmed);
                }
            }
        }

        public void AddVocabulary(IEnumerable<VocabularyItemDto> items)
        {
            foreach (var item in items)
            {
                var es = item.Es.Trim();
                var pl = item.Pl.Trim();
                if (es.Length > 0 && pl.Length > 0 && _vocabSeen.Add(es))
                {
                    Vocabulary.Add(new VocabularyItemDto(es, pl));
                }
            }
        }
    }

    private sealed class PdfImportJobState(Guid jobId)
    {
        private readonly Lock _gate = new();
        private string _status = "Queued";
        private int _processedChunks;
        private int _totalChunks;
        private int _importedTopicsCount;
        private string? _error;

        public Guid JobId { get; } = jobId;
        public DateTime? FinishedAtUtc { get; private set; }

        public void MarkProcessing(int totalChunks)
        {
            lock (_gate)
            {
                _status = "Processing";
                _totalChunks = totalChunks;
            }
        }

        public void IncrementProcessedChunks()
        {
            lock (_gate)
            {
                _processedChunks++;
            }
        }

        public void MarkCompleted(int importedTopicsCount)
        {
            lock (_gate)
            {
                _status = "Completed";
                _importedTopicsCount = importedTopicsCount;
                FinishedAtUtc = DateTime.UtcNow;
            }
        }

        public void MarkFailed(string error)
        {
            lock (_gate)
            {
                _status = "Failed";
                _error = error;
                FinishedAtUtc = DateTime.UtcNow;
            }
        }

        public PdfImportJobStatusDto ToDto()
        {
            lock (_gate)
            {
                return new PdfImportJobStatusDto(
                    JobId,
                    _status,
                    _processedChunks,
                    _totalChunks,
                    _importedTopicsCount,
                    _error);
            }
        }
    }
}
