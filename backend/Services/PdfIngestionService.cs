using System.Collections.Concurrent;
using System.Diagnostics;
using System.Globalization;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using Habla.Api.Data;
using Habla.Api.Data.Entities;
using Habla.Api.Models;
using Habla.Api.Services.Interfaces;
using Microsoft.EntityFrameworkCore;
using PdfSharp.Pdf;
using PdfSharp.Pdf.IO;
using UglyToad.PdfPig.DocumentLayoutAnalysis.TextExtractor;
using PdfPigDocument = UglyToad.PdfPig.PdfDocument;

namespace Habla.Api.Services;

// Extracts study PDFs via a Text-First PdfPig pipeline (with PDFsharp scan fallback), RPM-safe batching, and incremental SQLite persistence.
public sealed partial class PdfIngestionService(
    IServiceScopeFactory scopeFactory,
    ILogger<PdfIngestionService> logger) : IPdfIngestionService
{
    private const int MinAverageCharsPerPageForTextMode = 50;
    private const int MaxSectionsPerTextBatch = 3;
    private const int MaxCharsPerTextBatch = 4800;
    private const int MaxSingleSectionChars = 5500;
    private const int MaxUnstructuredPagesPerBatch = 3;
    private const int BinaryScanChunkPageSize = 4;
    private const int MaxHeadingLineLength = 120;

    // Pacing keeps background ingestion around 6-9 RPM, preserving headroom within the 15 RPM Free Tier cap.
    private static readonly TimeSpan MinRequestInterval = TimeSpan.FromMilliseconds(6500);
    private static readonly TimeSpan MinPostResponseCooldown = TimeSpan.FromMilliseconds(1500);
    private static readonly TimeSpan CompletedJobRetention = TimeSpan.FromHours(2);

    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    private const string PdfSanitizerSystemPrompt =
        """
        You are a strict Spanish linguistics editor (DELE A1-B1 standard). Analyze the provided excerpt from student study notes and return structured JSON matching the schema.

        TOPIC HIERARCHY RULE:
        - If the excerpt contains explicit lesson/topic headings (e.g. "Temat 1 – Hola!", "Temat Specjalny – W mieście", "Unit 3 - Travel"), create one topic object per heading and preserve the full heading prefix and title in its original language (keep Polish titles in Polish; do NOT translate Polish titles into Spanish; fix only obvious typos or punctuation spacing).
        - If the excerpt contains unstructured notes without explicit lesson headings, group coherent vocabulary and grammar concepts into clean topic(s) with concise Polish titles.

        EXHAUSTIVENESS RULE (CRITICAL):
        - Extract EVERY SINGLE Spanish word, expression, phrase, and example sentence present in each section. Do NOT summarize, do NOT cherry-pick only a few "key" items, and do NOT omit vocabulary entries.
        - Keep Polish translations faithful, natural, and concise.

        STRICT LINGUISTIC SANITIZATION RULE:
        - Student notes often contain typos, missing Spanish diacritics (á, é, í, ó, ú, ñ, ü, ¿, ¡), wrong gender articles (e.g. "el ciudad"), and flawed verb conjugations (e.g. "yo hable" for past tense, "estudiente", "alojamento", "eschucha").
        - REWRITE every single Spanish word, article, phrase, and sentence in 100% grammatically and orthographically correct European Spanish (es-ES).
        - Normalize all grammar structure names to canonical Spanish terminology (e.g. "Presente de Indicativo", "Pretérito Indefinido", "Pretérito Imperfecto", "Pretérito Perfecto", "Futuro Simple", "Condicional Simple", "Imperativo", "Subjuntivo Presente", "Verbos reflexivos", "Ser vs Estar", "Hay vs Estar", "Artículos definidos e indefinidos").
        - Populate each topic's grammarFocus with the specific canonical grammar concepts taught or illustrated in that topic (at least 1 concise item per topic).

        LANGUAGE PURITY RULE (STRICT):
        - Never use English in titles, grammarFocus, or vocabulary[].pl.
        - grammarFocus must be 100% canonical Spanish grammar terminology (never English, never Polish).
        - vocabulary[].pl must be 100% natural Polish (never English).
        - When numbering lessons in a Polish syllabus, use consistent "Temat N" prefix (not "Tema N" or "Lesson N").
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
                DeserializeList<string>(topic.GrammarFocusJson)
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
        var anyPersistedChanges = false;
        var currentBatchNumber = 0;
        var totalBatchCount = 0;

        using var scope = scopeFactory.CreateScope();
        var geminiService = scope.ServiceProvider.GetRequiredService<IGeminiService>();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();

        try
        {
            state.MarkAnalyzing("Analiza struktury i ekstrakcja tekstu z pliku PDF...");

            var plan = BuildIngestionPlan(pdfBytes, sourceName);
            if (plan.Batches.Count == 0)
            {
                state.MarkFailed("Uploaded PDF contains no readable pages.");
                return;
            }

            totalBatchCount = plan.Batches.Count;
            state.MarkProcessing(totalBatchCount, $"Wykryto {plan.ModeSummary} ({totalBatchCount} partii).");

            var existingTopicsForSource = await db.Topics
                .Where(t => !t.IsDemoSeed && t.SourceName == sourceName)
                .ToListAsync();

            var preExistingNormalizedTitles = new HashSet<string>(
                existingTopicsForSource.Select(t => NormalizeTitleKey(t.Title)),
                StringComparer.Ordinal);

            var topicsByNormalizedTitle = new Dictionary<string, Topic>(StringComparer.Ordinal);
            foreach (var existing in existingTopicsForSource)
            {
                topicsByNormalizedTitle.TryAdd(NormalizeTitleKey(existing.Title), existing);
            }

            var jobCreatedNormalizedTitles = new HashSet<string>(StringComparer.Ordinal);
            var detectedMaxLevel = plan.DocumentLevelHint ?? "A2";
            var detectedMaxLevelRank = GetLevelRank(detectedMaxLevel);

            var lastRequestStartedAt = Stopwatch.GetTimestamp();
            var hasSentAnyRequest = false;

            for (var index = 0; index < plan.Batches.Count; index++)
            {
                currentBatchNumber = index + 1;
                var batch = plan.Batches[index];

                // Skip structured batches whose explicit headings are already persisted for this source file.
                if (batch.ExplicitSections is { Count: > 0 })
                {
                    var pendingSections = batch.ExplicitSections
                        .Where(section => !preExistingNormalizedTitles.Contains(NormalizeTitleKey(section.Title)))
                        .ToList();

                    var skippedInBatch = batch.ExplicitSections.Count - pendingSections.Count;
                    if (pendingSections.Count == 0)
                    {
                        state.RecordSkippedBatch(
                            skippedInBatch,
                            batch.DisplayLabel,
                            $"Pominięto już zapisane lekcje ({batch.DisplayLabel}).");
                        continue;
                    }

                    if (skippedInBatch > 0)
                    {
                        state.AddSkippedTopics(skippedInBatch);
                        batch = IngestionBatch.FromTextSections(pendingSections);
                    }
                }

                if (hasSentAnyRequest)
                {
                    await WaitForRpmPacingAsync(lastRequestStartedAt, state, batch.DisplayLabel);
                }

                state.SetBatchActive(batch.DisplayLabel, $"Przetwarzanie: {batch.DisplayLabel}");
                lastRequestStartedAt = Stopwatch.GetTimestamp();
                hasSentAnyRequest = true;

                var levelHintClause = plan.DocumentLevelHint is not null
                    ? $" Detected document CEFR level hint: {plan.DocumentLevelHint}."
                    : string.Empty;

                var parts = BuildGeminiPartsForBatch(batch, sourceName, currentBatchNumber, totalBatchCount, levelHintClause);

                var result = await geminiService.GenerateStructuredAsync<PdfIngestionResultDto>(
                    GeminiTaskProfile.HeavyIngestion,
                    PdfSanitizerSystemPrompt,
                    [new GeminiContentTurn("user", parts)],
                    GeminiSchemas.PdfIngestionSchema,
                    state.SetStatusMessage,
                    CancellationToken.None);

                var batchLevel = NormalizeLevel(plan.DocumentLevelHint ?? result.DetectedLevel);
                var batchRank = GetLevelRank(batchLevel);
                if (batchRank > detectedMaxLevelRank)
                {
                    detectedMaxLevelRank = batchRank;
                    detectedMaxLevel = batchLevel;
                }

                var batchGlobalGrammar = result.GrammarStructures
                    .Select(g => g.Trim())
                    .Where(g => g.Length > 0)
                    .ToList();

                var batchImportedCount = 0;
                var batchSkippedCount = 0;
                var batchUpdatedExisting = false;
                var lastSavedTitle = batch.DisplayLabel;
                var now = DateTime.UtcNow;

                foreach (var extracted in result.Topics)
                {
                    var title = CollapseWhitespace(extracted.Title);
                    if (title.Length == 0)
                    {
                        continue;
                    }

                    var normalizedKey = NormalizeTitleKey(title);
                    var grammar = NormalizeGrammarList(
                        extracted.GrammarFocus.Count > 0 ? extracted.GrammarFocus : batchGlobalGrammar);
                    var vocab = NormalizeVocabularyList(extracted.Vocabulary);

                    if (topicsByNormalizedTitle.TryGetValue(normalizedKey, out var existingEntity))
                    {
                        if (jobCreatedNormalizedTitles.Contains(normalizedKey))
                        {
                            // Merge continuation chunks of an oversized lesson created during this same job.
                            MergeIntoExistingTopic(existingEntity, grammar, vocab, batchLevel);
                            batchUpdatedExisting = true;
                            lastSavedTitle = existingEntity.Title;
                        }
                        else
                        {
                            batchSkippedCount++;
                        }

                        continue;
                    }

                    var entity = new Topic
                    {
                        SourceName = sourceName,
                        Level = string.IsNullOrWhiteSpace(batchLevel) ? detectedMaxLevel : batchLevel,
                        Title = title,
                        GrammarFocusJson = JsonSerializer.Serialize(grammar, JsonOptions),
                        VocabularyJson = JsonSerializer.Serialize(vocab, JsonOptions),
                        IsDemoSeed = false,
                        CreatedAt = now
                    };

                    db.Topics.Add(entity);
                    topicsByNormalizedTitle[normalizedKey] = entity;
                    jobCreatedNormalizedTitles.Add(normalizedKey);
                    batchImportedCount++;
                    lastSavedTitle = title;
                }

                if (batchImportedCount > 0 || batchUpdatedExisting)
                {
                    await db.SaveChangesAsync();
                    anyPersistedChanges = true;
                }

                state.RecordBatchCompleted(batchImportedCount, batchSkippedCount, lastSavedTitle);
            }

            if (anyPersistedChanges)
            {
                state.MarkFinalizing("Aktualizacja profilu gramatycznego...");
                await RecalculateLearnerProfileAsync(db);
                anyPersistedChanges = false;
            }

            var snapshot = state.ToDto();
            if (snapshot is { ImportedTopicsCount: 0, SkippedTopicsCount: 0 })
            {
                state.MarkFailed("Nie udało się wyodrębnić żadnych tematów z przesłanego pliku PDF.");
                return;
            }

            var completionMessage = snapshot switch
            {
                { SkippedTopicsCount: > 0, ImportedTopicsCount: 0 } =>
                    $"Wszystkie tematy z pliku '{sourceName}' były już wcześniej zaimportowane (pominięto: {snapshot.SkippedTopicsCount}).",
                { SkippedTopicsCount: > 0 } =>
                    $"Zakończono import - zapisano {snapshot.ImportedTopicsCount} nowych tematów (pominięto istniejące: {snapshot.SkippedTopicsCount}).",
                _ => $"Import zakończony - zapisano {snapshot.ImportedTopicsCount} tematów."
            };

            state.MarkCompleted(completionMessage);

            LogImportCompleted(
                logger,
                state.JobId,
                sourceName,
                snapshot.ImportedTopicsCount,
                snapshot.SkippedTopicsCount,
                totalBatchCount);
        }
        catch (Exception ex)
        {
            LogImportFailed(logger, ex, state.JobId, sourceName);

            var snapshot = state.ToDto();
            var failureMessage = snapshot.ImportedTopicsCount > 0
                ? $"Przerwano na partii {currentBatchNumber}/{totalBatchCount} ({ex.Message}). Zapisano już {snapshot.ImportedTopicsCount} tematów - wgraj plik ponownie, aby dokończyć pozostałe lekcje."
                : ex.Message;

            state.MarkFailed(failureMessage);
        }
        finally
        {
            if (anyPersistedChanges)
            {
                try
                {
                    await RecalculateLearnerProfileAsync(db);
                }
                catch (Exception profileEx)
                {
                    LogLearnerProfileRecalcFailed(logger, profileEx, state.JobId);
                }
            }
        }
    }

    private static async Task WaitForRpmPacingAsync(
        long lastRequestStartedAt,
        PdfImportJobState state,
        string nextBatchLabel)
    {
        var elapsed = Stopwatch.GetElapsedTime(lastRequestStartedAt);
        var remainingToMinInterval = MinRequestInterval - elapsed;
        var delay = remainingToMinInterval > MinPostResponseCooldown
            ? remainingToMinInterval
            : MinPostResponseCooldown;

        if (delay > TimeSpan.Zero)
        {
            state.SetStatusMessage($"Odstęp bezpieczeństwa RPM przed: {nextBatchLabel}...");
            await Task.Delay(delay);
        }
    }

    private static IReadOnlyList<GeminiInputPart> BuildGeminiPartsForBatch(
        IngestionBatch batch,
        string sourceName,
        int batchNumber,
        int totalBatches,
        string levelHintClause)
    {
        if (batch.TextContent is not null)
        {
            var structureHint = batch.ExplicitSections is { Count: > 0 }
                ? $"This batch contains {batch.ExplicitSections.Count} explicit lesson section(s). Return one topic per heading and extract EVERY vocabulary item, phrase, and example sentence without omissions."
                : "This batch contains unstructured study notes. Organize all vocabulary, phrases, and grammar into coherent Polish-titled topic(s) without omitting any items.";

            var prompt =
                $"""
                Source file: '{sourceName}' (batch {batchNumber} of {totalBatches}).{levelHintClause}
                {structureHint}

                --- STUDY NOTES EXCERPT ---
                {batch.TextContent}
                """;

            return [GeminiInputPart.FromText(prompt)];
        }

        var binaryPrompt =
            $"Source file: '{sourceName}' (scanned PDF chunk {batchNumber} of {totalBatches}, {batch.DisplayLabel}).{levelHintClause} Extract EVERY study topic, canonical Spanish grammar structure, and ALL Spanish-Polish vocabulary/phrase pairs from these pages without omitting items.";

        return [GeminiInputPart.FromText(binaryPrompt), GeminiInputPart.FromPdf(batch.PdfBytes!)];
    }

    private IngestionPlan BuildIngestionPlan(byte[] pdfBytes, string sourceName)
    {
        List<string> pageTexts;
        try
        {
            pageTexts = ExtractPageTextsWithPdfPig(pdfBytes);
        }
        catch (Exception ex)
        {
            LogPdfPigFallback(logger, ex, sourceName);
            var fallbackBatches = SliceBinaryPdfForScanFallback(pdfBytes);
            return new IngestionPlan(
                fallbackBatches,
                DetectLevelFromText(sourceName),
                $"tryb binarny (fallback, {fallbackBatches.Count} cz.)");
        }

        if (pageTexts.Count == 0)
        {
            return new IngestionPlan([], null, "brak stron");
        }

        var totalNonWhitespace = pageTexts.Sum(CountNonWhitespaceChars);
        var avgCharsPerPage = totalNonWhitespace / pageTexts.Count;

        if (avgCharsPerPage < MinAverageCharsPerPageForTextMode)
        {
            var binaryBatches = SliceBinaryPdfForScanFallback(pdfBytes);
            var filenameLevel = DetectLevelFromText(sourceName);
            return new IngestionPlan(
                binaryBatches,
                filenameLevel,
                $"tryb skanów ({pageTexts.Count} str.)");
        }

        var cleanedPages = StripRepeatedBoilerplateLines(pageTexts);
        var sampleText = string.Join('\n', pageTexts.Take(3));
        var documentLevelHint = DetectLevelFromText(sourceName) ?? DetectLevelFromText(sampleText);

        var explicitSections = SplitByExplicitHeadings(cleanedPages);
        if (explicitSections.Count >= 2)
        {
            var batches = PackExplicitSectionsIntoBatches(explicitSections);
            return new IngestionPlan(
                batches,
                documentLevelHint,
                $"tryb tekstowy: {explicitSections.Count} sekcji lekcji");
        }

        var unstructuredBatches = PackUnstructuredPagesIntoBatches(cleanedPages);
        return new IngestionPlan(
            unstructuredBatches,
            documentLevelHint,
            $"tryb tekstowy: {pageTexts.Count} str.");
    }

    private static List<string> ExtractPageTextsWithPdfPig(byte[] pdfBytes)
    {
        using var document = PdfPigDocument.Open(pdfBytes);
        return
        [
            .. document.GetPages()
                .Select(page => NormalizeLineEndings(ContentOrderTextExtractor.GetText(page) ?? string.Empty))
        ];
    }

    private static List<string> StripRepeatedBoilerplateLines(List<string> pageTexts)
    {
        if (pageTexts.Count < 4)
        {
            return [.. pageTexts];
        }

        // Identify short lines that repeat at the top/bottom of many pages (e.g. "Hiszpański", "A1", page numbers).
        var linePageFrequency = new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase);
        foreach (var page in pageTexts)
        {
            var seenOnPage = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            var lines = page.Split('\n');
            var edgeLines = lines.Take(4).Concat(lines.TakeLast(3));
            foreach (var rawLine in edgeLines)
            {
                var trimmed = CollapseWhitespace(rawLine);
                if (trimmed.Length is > 0 and <= 32 && !IsExplicitHeading(trimmed) && seenOnPage.Add(trimmed))
                {
                    linePageFrequency[trimmed] = linePageFrequency.GetValueOrDefault(trimmed) + 1;
                }
            }
        }

        var repetitionThreshold = Math.Max(3, (int)Math.Ceiling(pageTexts.Count * 0.25));
        var repeatedHeaders = linePageFrequency
            .Where(kv => kv.Value >= repetitionThreshold)
            .Select(kv => kv.Key)
            .ToHashSet(StringComparer.OrdinalIgnoreCase);

        var cleaned = new List<string>(pageTexts.Count);
        foreach (var page in pageTexts)
        {
            var builder = new StringBuilder(page.Length);
            foreach (var rawLine in page.Split('\n'))
            {
                var trimmed = CollapseWhitespace(rawLine);
                if (trimmed.Length == 0)
                {
                    builder.Append('\n');
                    continue;
                }

                if (repeatedHeaders.Contains(trimmed) || StandalonePageNumberRegex().IsMatch(trimmed))
                {
                    continue;
                }

                builder.AppendLine(trimmed);
            }

            cleaned.Add(builder.ToString().Trim());
        }

        return cleaned;
    }

    private static List<TextSection> SplitByExplicitHeadings(IReadOnlyList<string> cleanedPages)
    {
        var fullText = string.Join("\n\n", cleanedPages.Where(p => !string.IsNullOrWhiteSpace(p)));
        var sections = new List<TextSection>();

        string? currentTitle = null;
        var currentBody = new StringBuilder();

        foreach (var rawLine in fullText.Split('\n'))
        {
            var line = rawLine.Trim();
            if (IsExplicitHeading(line))
            {
                FlushSection(sections, currentTitle, currentBody);
                currentTitle = CollapseWhitespace(line);
                currentBody.Clear();
                currentBody.AppendLine(currentTitle);
                continue;
            }

            if (currentTitle is not null)
            {
                currentBody.AppendLine(line);
            }
        }

        FlushSection(sections, currentTitle, currentBody);
        return sections;
    }

    private static void FlushSection(List<TextSection> sections, string? title, StringBuilder body)
    {
        if (string.IsNullOrWhiteSpace(title))
        {
            return;
        }

        var content = CollapseBlankLines(body.ToString()).Trim();
        if (content.Length <= title.Length + 10)
        {
            return;
        }

        if (content.Length <= MaxSingleSectionChars)
        {
            sections.Add(new TextSection(title, content));
            return;
        }

        // Split exceptionally long single lessons on line boundaries while keeping the same heading title.
        var parts = SplitOversizedText(content, MaxSingleSectionChars);
        sections.AddRange(parts.Select((part, index) => new TextSection(title, index == 0 ? part : $"{title}\n{part}")));
    }

    private static List<IngestionBatch> PackExplicitSectionsIntoBatches(IReadOnlyList<TextSection> sections)
    {
        var batches = new List<IngestionBatch>();
        var currentGroup = new List<TextSection>();
        var currentLength = 0;

        foreach (var section in sections)
        {
            var wouldExceedCount = currentGroup.Count >= MaxSectionsPerTextBatch;
            var wouldExceedChars = currentGroup.Count > 0 && currentLength + section.Content.Length > MaxCharsPerTextBatch;

            if (wouldExceedCount || wouldExceedChars)
            {
                batches.Add(IngestionBatch.FromTextSections(currentGroup));
                currentGroup = [];
                currentLength = 0;
            }

            currentGroup.Add(section);
            currentLength += section.Content.Length;
        }

        if (currentGroup.Count > 0)
        {
            batches.Add(IngestionBatch.FromTextSections(currentGroup));
        }

        return batches;
    }

    private static List<IngestionBatch> PackUnstructuredPagesIntoBatches(List<string> cleanedPages)
    {
        var batches = new List<IngestionBatch>();
        var buffer = new StringBuilder();
        var batchStartPage = 1;
        var pagesInBatch = 0;

        for (var i = 0; i < cleanedPages.Count; i++)
        {
            var pageNumber = i + 1;
            var pageText = CollapseBlankLines(cleanedPages[i]).Trim();
            switch (pageText.Length)
            {
                case 0:
                    continue;
                case > MaxCharsPerTextBatch:
                {
                    if (buffer.Length > 0)
                    {
                        batches.Add(IngestionBatch.FromUnstructuredText(
                            FormatPageRange(batchStartPage, pageNumber - 1),
                            buffer.ToString().Trim()));
                        buffer.Clear();
                        pagesInBatch = 0;
                    }

                    var splits = SplitOversizedText(pageText, MaxCharsPerTextBatch);
                    batches.AddRange(splits.Select((split, partIdx) =>
                        IngestionBatch.FromUnstructuredText(
                            $"Strona {pageNumber} (cz. {partIdx + 1}/{splits.Count})",
                            split)));

                    batchStartPage = pageNumber + 1;
                    continue;
                }
            }

            if (pagesInBatch > 0
                && (pagesInBatch >= MaxUnstructuredPagesPerBatch || buffer.Length + pageText.Length > MaxCharsPerTextBatch))
            {
                batches.Add(IngestionBatch.FromUnstructuredText(
                    FormatPageRange(batchStartPage, pageNumber - 1),
                    buffer.ToString().Trim()));
                buffer.Clear();
                pagesInBatch = 0;
                batchStartPage = pageNumber;
            }

            if (pagesInBatch == 0)
            {
                batchStartPage = pageNumber;
            }

            if (buffer.Length > 0)
            {
                buffer.Append("\n\n");
            }

            buffer.Append(pageText);
            pagesInBatch++;
        }

        if (buffer.Length > 0)
        {
            batches.Add(IngestionBatch.FromUnstructuredText(
                FormatPageRange(batchStartPage, cleanedPages.Count),
                buffer.ToString().Trim()));
        }

        return batches;
    }

    private static List<IngestionBatch> SliceBinaryPdfForScanFallback(byte[] pdfBytes)
    {
        using var inputStream = new MemoryStream(pdfBytes, writable: false);
        using var inputDocument = PdfReader.Open(inputStream, PdfDocumentOpenMode.Import);

        var pageCount = inputDocument.PageCount;
        switch (pageCount)
        {
            case 0:
                return [];
            case <= BinaryScanChunkPageSize:
                return [IngestionBatch.FromBinaryPdf(FormatPageRange(1, pageCount), pdfBytes)];
        }

        var batches = new List<IngestionBatch>();
        for (var startPage = 0; startPage < pageCount; startPage += BinaryScanChunkPageSize)
        {
            var endPage = Math.Min(startPage + BinaryScanChunkPageSize, pageCount);
            using var chunkDocument = new PdfDocument();
            for (var pageIndex = startPage; pageIndex < endPage; pageIndex++)
            {
                chunkDocument.AddPage(inputDocument.Pages[pageIndex]);
            }

            using var chunkStream = new MemoryStream();
            chunkDocument.Save(chunkStream, closeStream: false);
            batches.Add(IngestionBatch.FromBinaryPdf(
                FormatPageRange(startPage + 1, endPage),
                chunkStream.ToArray()));
        }

        return batches;
    }

    private static List<string> SplitOversizedText(string text, int maxChars)
    {
        var result = new List<string>();
        var current = new StringBuilder();

        foreach (var line in text.Split('\n'))
        {
            if (current.Length > 0 && current.Length + line.Length + 1 > maxChars)
            {
                result.Add(current.ToString().Trim());
                current.Clear();
            }

            current.AppendLine(line);
        }

        if (current.Length > 0)
        {
            result.Add(current.ToString().Trim());
        }

        return result;
    }

    private static void MergeIntoExistingTopic(
        Topic target,
        IReadOnlyList<string> newGrammar,
        IReadOnlyList<VocabularyItemDto> newVocab,
        string candidateLevel)
    {
        var mergedGrammar = DeserializeList<string>(target.GrammarFocusJson);
        var grammarSeen = new HashSet<string>(mergedGrammar, StringComparer.OrdinalIgnoreCase);
        mergedGrammar.AddRange(newGrammar.Where(grammarSeen.Add));

        var mergedVocab = DeserializeList<VocabularyItemDto>(target.VocabularyJson);
        var vocabSeen = new HashSet<string>(mergedVocab.Select(v => v.Es), StringComparer.OrdinalIgnoreCase);
        mergedVocab.AddRange(newVocab.Where(item => vocabSeen.Add(item.Es)));

        if (GetLevelRank(candidateLevel) > GetLevelRank(target.Level))
        {
            target.Level = candidateLevel;
        }

        target.GrammarFocusJson = JsonSerializer.Serialize(mergedGrammar, JsonOptions);
        target.VocabularyJson = JsonSerializer.Serialize(mergedVocab, JsonOptions);
    }

    private static List<string> NormalizeGrammarList(IEnumerable<string> items)
    {
        var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        return
        [
            .. items
                .Select(CollapseWhitespace)
                .Where(trimmed => trimmed.Length > 0 && seen.Add(trimmed))
        ];
    }

    private static List<VocabularyItemDto> NormalizeVocabularyList(IEnumerable<VocabularyItemDto> items)
    {
        var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        return
        [
            .. items
                .Select(item => new VocabularyItemDto(CollapseWhitespace(item.Es), CollapseWhitespace(item.Pl)))
                .Where(item => item.Es.Length > 0 && item.Pl.Length > 0 && seen.Add(item.Es))
        ];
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

    private static bool IsExplicitHeading(string line)
    {
        return line.Length is >= 4 and <= MaxHeadingLineLength
            && ExplicitHeadingRegex().IsMatch(line);
    }

    private static string? DetectLevelFromText(string text)
    {
        var match = CefrLevelRegex().Match(text);
        return match.Success ? match.Value.ToUpperInvariant() : null;
    }

    private static int CountNonWhitespaceChars(string text)
    {
        return text.Count(ch => !char.IsWhiteSpace(ch));
    }

    private static string FormatPageRange(int startPage, int endPage)
    {
        return startPage >= endPage ? $"Strona {startPage}" : $"Strony {startPage}-{endPage}";
    }

    private static string NormalizeLineEndings(string text)
    {
        return text.Replace("\r\n", "\n", StringComparison.Ordinal).Replace('\r', '\n');
    }

    private static string CollapseWhitespace(string? text)
    {
        return string.IsNullOrWhiteSpace(text)
            ? string.Empty
            : MultiSpaceRegex().Replace(text.Trim(), " ");
    }

    private static string CollapseBlankLines(string text)
    {
        return MultiBlankLineRegex().Replace(text, "\n\n");
    }

    private static string NormalizeTitleKey(string title)
    {
        var collapsed = CollapseWhitespace(title)
            .Replace('–', '-')
            .Replace('—', '-')
            .ToLowerInvariant();

        // Match numbered lessons deterministically by their numeric index even if punctuation or spelling is sanitized.
        var numberedMatch = NumberedHeadingKeyRegex().Match(collapsed);
        if (numberedMatch.Success)
        {
            return $"lesson-num:{numberedMatch.Groups[1].Value}";
        }

        var withoutPunctuation = TitlePunctuationRegex().Replace(collapsed, " ");
        var normalized = withoutPunctuation.Normalize(NormalizationForm.FormD);
        var builder = new StringBuilder(normalized.Length);
        foreach (var ch in normalized.Where(ch => CharUnicodeInfo.GetUnicodeCategory(ch) != UnicodeCategory.NonSpacingMark))
        {
            builder.Append(ch == 'ł' ? 'l' : ch);
        }

        return CollapseWhitespace(builder.ToString());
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

    [GeneratedRegex(
        @"^(?:Temat|Lekcja|Rozdział|Dział|Moduł|Tema|Lección|Unidad|Unit|Lesson|Chapter|Module)\s+(?:\d+|Specjaln\w*|Especial\w*|Special\b|Extra\b|Dodatkow\w*)(?:\s*[:–—-]\s*.+|\s+.+)?$",
        RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex ExplicitHeadingRegex();

    [GeneratedRegex(@"\b(A1|A2|B1)\b", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex CefrLevelRegex();

    [GeneratedRegex(@"^\d{1,4}$", RegexOptions.CultureInvariant)]
    private static partial Regex StandalonePageNumberRegex();

    [GeneratedRegex(@"\s+", RegexOptions.CultureInvariant)]
    private static partial Regex MultiSpaceRegex();

    [GeneratedRegex(@"\n{3,}", RegexOptions.CultureInvariant)]
    private static partial Regex MultiBlankLineRegex();

    [GeneratedRegex(
        @"^(?:temat|lekcja|rozdział|dział|moduł|tema|lección|unidad|unit|lesson|chapter|module)\s+(\d+)\b",
        RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex NumberedHeadingKeyRegex();

    [GeneratedRegex(@"[^\p{L}\p{N}\s]+", RegexOptions.CultureInvariant)]
    private static partial Regex TitlePunctuationRegex();

    private sealed record TextSection(string Title, string Content);

    private sealed record IngestionPlan(
        List<IngestionBatch> Batches,
        string? DocumentLevelHint,
        string ModeSummary);

    private sealed class IngestionBatch
    {
        public string DisplayLabel { get; }
        public string? TextContent { get; }
        public byte[]? PdfBytes { get; }
        public IReadOnlyList<TextSection>? ExplicitSections { get; }

        private IngestionBatch(
            string displayLabel,
            string? textContent,
            byte[]? pdfBytes,
            IReadOnlyList<TextSection>? explicitSections)
        {
            DisplayLabel = displayLabel;
            TextContent = textContent;
            PdfBytes = pdfBytes;
            ExplicitSections = explicitSections;
        }

        public static IngestionBatch FromTextSections(IReadOnlyList<TextSection> sections)
        {
            var label = sections.Count == 1
                ? sections[0].Title
                : $"{sections[0].Title} ... {sections[^1].Title}";
            var content = string.Join("\n\n---\n\n", sections.Select(s => s.Content));
            return new IngestionBatch(label, content, null, [.. sections]);
        }

        public static IngestionBatch FromUnstructuredText(string label, string text)
        {
            return new IngestionBatch(label, text, null, null);
        }

        public static IngestionBatch FromBinaryPdf(string label, byte[] pdfBytes)
        {
            return new IngestionBatch(label, null, pdfBytes, null);
        }
    }

    private sealed class PdfImportJobState(Guid jobId)
    {
        private readonly Lock _gate = new();
        private string _status = "Queued";
        private string _phase = "Queued";
        private int _processedChunks;
        private int _totalChunks;
        private int _importedTopicsCount;
        private int _skippedTopicsCount;
        private string? _currentItem;
        private string? _statusMessage;
        private string? _error;

        public Guid JobId { get; } = jobId;
        public DateTime? FinishedAtUtc { get; private set; }

        public void MarkAnalyzing(string message)
        {
            lock (_gate)
            {
                _status = "Processing";
                _phase = "Analyzing";
                _statusMessage = message;
            }
        }

        public void MarkProcessing(int totalChunks, string message)
        {
            lock (_gate)
            {
                _status = "Processing";
                _phase = "Processing";
                _totalChunks = totalChunks;
                _statusMessage = message;
            }
        }

        public void SetBatchActive(string currentItem, string message)
        {
            lock (_gate)
            {
                _currentItem = currentItem;
                _statusMessage = message;
            }
        }

        public void SetStatusMessage(string message)
        {
            lock (_gate)
            {
                _statusMessage = message;
            }
        }

        public void AddSkippedTopics(int skippedCount)
        {
            lock (_gate)
            {
                _skippedTopicsCount += skippedCount;
            }
        }

        public void RecordSkippedBatch(int skippedCount, string currentItem, string message)
        {
            lock (_gate)
            {
                _processedChunks++;
                _skippedTopicsCount += skippedCount;
                _currentItem = currentItem;
                _statusMessage = message;
            }
        }

        public void RecordBatchCompleted(int importedCount, int skippedCount, string currentItem)
        {
            lock (_gate)
            {
                _processedChunks++;
                _importedTopicsCount += importedCount;
                _skippedTopicsCount += skippedCount;
                _currentItem = currentItem;
                _statusMessage = $"Zapisano partię {_processedChunks}/{_totalChunks} ({currentItem}).";
            }
        }

        public void MarkFinalizing(string message)
        {
            lock (_gate)
            {
                _phase = "Finalizing";
                _statusMessage = message;
            }
        }

        public void MarkCompleted(string message)
        {
            lock (_gate)
            {
                _status = "Completed";
                _phase = "Completed";
                _statusMessage = message;
                FinishedAtUtc = DateTime.UtcNow;
            }
        }

        public void MarkFailed(string error)
        {
            lock (_gate)
            {
                _status = "Failed";
                _phase = "Failed";
                _error = error;
                _statusMessage = "Import przerwany.";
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
                    _phase,
                    _processedChunks,
                    _totalChunks,
                    _importedTopicsCount,
                    _skippedTopicsCount,
                    _currentItem,
                    _statusMessage,
                    _error);
            }
        }
    }

    [LoggerMessage(
        Level = LogLevel.Information,
        Message = "PDF import job {JobId} completed for {SourceName}: {ImportedCount} imported, {SkippedCount} skipped across {BatchCount} batch(es)")]
    private static partial void LogImportCompleted(
        ILogger logger,
        Guid jobId,
        string sourceName,
        int importedCount,
        int skippedCount,
        int batchCount);

    [LoggerMessage(Level = LogLevel.Error, Message = "PDF import job {JobId} failed for {SourceName}")]
    private static partial void LogImportFailed(ILogger logger, Exception ex, Guid jobId, string sourceName);

    [LoggerMessage(
        Level = LogLevel.Warning,
        Message = "Failed to recalculate LearnerProfile after partial PDF import job {JobId}")]
    private static partial void LogLearnerProfileRecalcFailed(ILogger logger, Exception ex, Guid jobId);

    [LoggerMessage(
        Level = LogLevel.Warning,
        Message = "PdfPig text extraction failed for {SourceName}; falling back to binary PDF chunking")]
    private static partial void LogPdfPigFallback(ILogger logger, Exception ex, string sourceName);
}
