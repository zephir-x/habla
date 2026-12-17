using System.Diagnostics;
using System.Globalization;
using System.Text;
using System.Text.Json;
using Habla.Api.Data;
using Habla.Api.Data.Entities;
using Habla.Api.Models;
using Habla.Api.Services.Interfaces;
using Microsoft.EntityFrameworkCore;

namespace Habla.Api.Services;

// Implements Roleplay (Dual-Loop) and Voice Drill pipelines with SSE speculative TTS, compact prompts, and Owner/Sandbox isolation.
public sealed partial class SessionService(
    AppDbContext db,
    IGeminiService geminiService,
    ITtsService ttsService,
    IQuotaService quotaService,
    ILogger<SessionService> logger) : ISessionService
{
    private const int MaxRoleplayContextMessages = 6;
    private const int MaxTopicVocabularyInPrompt = 12;
    private const int MaxActiveWeakSpotsInPrompt = 3;
    private const int MaxAllowedGrammarInPrompt = 12;

    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web)
    {
        PropertyNameCaseInsensitive = true
    };

    public async Task<RoleplayStartResponse> StartRoleplayAsync(
        RoleplayStartRequest request,
        bool isOwner,
        string clientIp,
        CancellationToken ct = default)
    {
        var totalSw = Stopwatch.StartNew();
        if (!isOwner)
        {
            await EnsureSandboxAvailableAsync(clientIp, ct);
        }

        var isEnglish = ResolveIsEnglish(isOwner, request.UiLang);
        var topic = await ResolveTopicAsync(request.TopicId, isOwner, ct);
        var localizedTitle = DemoSeeder.GetLocalizedDemoTitle(topic.Title, isEnglish);
        var (maxLevel, rawAllowedGrammar) = await GetGrammarGuardrailsAsync(isOwner, ct);
        var allowedGrammar = CompactAllowedGrammar(topic, rawAllowedGrammar);
        var activeWeakSpots = await GetActiveWeakSpotsAsync(isOwner, ct);
        var topicVocab = DeserializeList<VocabularyItemDto>(topic.VocabularyJson)
            .Take(MaxTopicVocabularyInPrompt)
            .ToList();

        var systemInstruction = BuildRoleplayStartPrompt(
            localizedTitle,
            topic.Level,
            maxLevel,
            allowedGrammar,
            topicVocab,
            activeWeakSpots,
            isEnglish);

        // Start Azure TTS speculatively as soon as openingLineEs closes in the Gemini SSE stream.
        Task<byte[]>? speculativeTtsTask = null;
        string? speculativeTtsText = null;
        var geminiSw = Stopwatch.StartNew();
        var scenario = await geminiService.GenerateStructuredStreamingAsync<RoleplayScenarioDto>(
            GeminiTaskProfile.HeavyPlanning,
            systemInstruction,
            [new GeminiContentTurn("user", [GeminiInputPart.FromText("Generate the Spanish roleplay scenario card now.")])],
            GeminiSchemas.RoleplayScenarioSchema,
            partialJson =>
            {
                if (speculativeTtsTask is not null
                    || !TryExtractCompletedJsonStringField(partialJson, "openingLineEs", out var extractedOpening)
                    || string.IsNullOrWhiteSpace(extractedOpening))
                {
                    return;
                }

                speculativeTtsText = extractedOpening.Trim();
                speculativeTtsTask = ttsService.SynthesizeMp3Async(
                    speculativeTtsText,
                    slow: false,
                    isOwner: isOwner,
                    ct);
            },
            ct);
        geminiSw.Stop();

        var normalizedGoals = scenario.GoalsPl
            .Select(g => g.Trim())
            .Where(g => g.Length > 0)
            .Take(3)
            .ToList();

        var normalizedScenario = new RoleplayScenarioDto(
            scenario.ScenarioTitlePl.Trim(),
            scenario.SettingPl.Trim(),
            scenario.AiRole.Trim(),
            normalizedGoals,
            scenario.OpeningLineEs.Trim(),
            string.IsNullOrWhiteSpace(scenario.OpeningLinePl) ? string.Empty : scenario.OpeningLinePl.Trim());

        var ttsWaitSw = Stopwatch.StartNew();
        var (openingAudio, usedSpeculativeTts) = await ResolveSpeculativeAudioAsync(
            speculativeTtsTask,
            speculativeTtsText,
            normalizedScenario.OpeningLineEs,
            isOwner,
            ct);
        ttsWaitSw.Stop();

        LogRoleplayStartPipeline(
            logger,
            geminiSw.ElapsedMilliseconds,
            ttsWaitSw.ElapsedMilliseconds,
            usedSpeculativeTts,
            totalSw.ElapsedMilliseconds);

        if (!isOwner)
        {
            return new RoleplayStartResponse(
                null,
                topic.Id,
                localizedTitle,
                normalizedScenario,
                Convert.ToBase64String(openingAudio));
        }

        var storedState = new StoredRoleplayState(normalizedScenario, []);
        var session = new Session
        {
            Id = Guid.NewGuid(),
            Mode = "Roleplay",
            TopicId = topic.Id,
            ScenarioJson = JsonSerializer.Serialize(storedState, JsonOptions),
            Status = "Active",
            CreatedAt = DateTime.UtcNow
        };

        db.Sessions.Add(session);
        db.Messages.Add(new Message
        {
            SessionId = session.Id,
            Role = "Assistant",
            Transcript = normalizedScenario.OpeningLineEs,
            CreatedAt = DateTime.UtcNow
        });

        await db.SaveChangesAsync(ct);

        return new RoleplayStartResponse(
            session.Id,
            topic.Id,
            topic.Title,
            normalizedScenario,
            Convert.ToBase64String(openingAudio));
    }

    public async Task<RoleplayTurnResponse> ProcessRoleplayTurnAsync(
        RoleplayTurnInput input,
        bool isOwner,
        string clientIp,
        CancellationToken ct = default)
    {
        GeminiInputPart audioPart;
        try
        {
            audioPart = GeminiInputPart.FromAudio(input.AudioBytes, input.RawMimeType);
        }
        catch (ArgumentException ex)
        {
            throw new ServiceOperationException(StatusCodes.Status400BadRequest, ex.Message);
        }

        Session? ownerSession = null;
        StoredRoleplayState? ownerState = null;
        Topic topic;
        RoleplayScenarioDto scenario;
        List<int> completedGoalIndexes;
        List<RoleplayHistoryMessageDto> recentHistory;

        if (isOwner && input.SessionId is { } sessionId)
        {
            ownerSession = await db.Sessions
                .Include(s => s.Topic)
                .FirstOrDefaultAsync(s => s.Id == sessionId && s.Mode == "Roleplay", ct);

            if (ownerSession is null)
            {
                throw new ServiceOperationException(StatusCodes.Status404NotFound, "Roleplay session not found.");
            }

            if (!string.Equals(ownerSession.Status, "Active", StringComparison.OrdinalIgnoreCase))
            {
                throw new ServiceOperationException(StatusCodes.Status400BadRequest, "Roleplay session is already finished.");
            }

            ownerState = DeserializeStoredRoleplayState(ownerSession.ScenarioJson);
            topic = ownerSession.Topic;
            scenario = ownerState.Scenario;
            completedGoalIndexes = [.. ownerState.CompletedGoalIndexes];

            var dbMessages = await db.Messages
                .AsNoTracking()
                .Where(m => m.SessionId == ownerSession.Id)
                .OrderByDescending(m => m.Id)
                .Take(MaxRoleplayContextMessages)
                .ToListAsync(ct);

            dbMessages.Reverse();
            recentHistory = [.. dbMessages.Select(m => new RoleplayHistoryMessageDto(m.Role, m.Transcript))];
        }
        else
        {
            if (input.SandboxState is null)
            {
                throw new ServiceOperationException(
                    StatusCodes.Status400BadRequest,
                    isOwner
                        ? "Either sessionId or sandboxState must be provided."
                        : "sandboxState is required for Public Sandbox turns.");
            }

            topic = await ResolveTopicAsync(input.SandboxState.TopicId, isOwner, ct);
            scenario = input.SandboxState.Scenario;
            completedGoalIndexes = input.SandboxState.CompletedGoalIndexes is { } goals
                ? [.. goals.Distinct()]
                : [];
            recentHistory = [.. (input.SandboxState.History ?? []).TakeLast(MaxRoleplayContextMessages)];
        }

        if (!isOwner)
        {
            var consumed = await quotaService.TryConsumeSandboxTurnAsync(clientIp, ct);
            if (!consumed)
            {
                throw new ServiceOperationException(
                    StatusCodes.Status429TooManyRequests,
                    "Daily Sandbox quota has been reached. Try again after midnight UTC.");
            }
        }

        var isEnglish = ResolveIsEnglish(isOwner, input.UiLang);
        var totalSw = Stopwatch.StartNew();
        var (maxLevel, rawAllowedGrammar) = await GetGrammarGuardrailsAsync(isOwner, ct);
        var allowedGrammar = CompactAllowedGrammar(topic, rawAllowedGrammar);
        var activeWeakSpots = await GetActiveWeakSpotsAsync(isOwner, ct);
        var topicVocab = DeserializeList<VocabularyItemDto>(topic.VocabularyJson)
            .Take(MaxTopicVocabularyInPrompt)
            .ToList();

        var systemInstruction = BuildRoleplayTurnPrompt(
            scenario,
            completedGoalIndexes,
            maxLevel,
            allowedGrammar,
            topicVocab,
            activeWeakSpots,
            isEnglish);

        var contents = BuildRoleplayTurnContents(recentHistory, audioPart);

        // Trigger Azure TTS in parallel the millisecond userTranscript is non-empty and assistantReplyEs completes in SSE.
        Task<byte[]>? speculativeTtsTask = null;
        string? speculativeTtsText = null;
        var geminiSw = Stopwatch.StartNew();
        var turnOutput = await geminiService.GenerateStructuredStreamingAsync<RoleplayTurnModelOutput>(
            GeminiTaskProfile.FastTurn,
            systemInstruction,
            contents,
            GeminiSchemas.RoleplayTurnSchema,
            partialJson =>
            {
                if (speculativeTtsTask is not null
                    || !TryExtractCompletedJsonStringField(partialJson, "userTranscript", out var rawTranscript)
                    || string.IsNullOrWhiteSpace(SanitizeUserTranscript(rawTranscript))
                    || !TryExtractCompletedJsonStringField(partialJson, "assistantReplyEs", out var extractedReply)
                    || string.IsNullOrWhiteSpace(extractedReply))
                {
                    return;
                }

                speculativeTtsText = extractedReply.Trim();
                speculativeTtsTask = ttsService.SynthesizeMp3Async(
                    speculativeTtsText,
                    slow: false,
                    isOwner: isOwner,
                    ct);
            },
            ct);
        geminiSw.Stop();

        var assistantReplyEs = turnOutput.AssistantReplyEs.Trim();
        var assistantReplyPl = string.IsNullOrWhiteSpace(turnOutput.AssistantReplyPl)
            ? string.Empty
            : turnOutput.AssistantReplyPl.Trim();
        var userTranscript = SanitizeUserTranscript(turnOutput.UserTranscript);

        // If no intelligible speech was detected, ask learner to retry without recording mistakes or burning TTS quota.
        if (string.IsNullOrWhiteSpace(userTranscript))
        {
            ObserveFaultedTask(speculativeTtsTask);
            LogRoleplayTurnNoSpeech(
                logger,
                input.AudioBytes.Length,
                geminiSw.ElapsedMilliseconds,
                totalSw.ElapsedMilliseconds);

            return new RoleplayTurnResponse(
                string.Empty,
                string.Empty,
                string.Empty,
                string.Empty,
                [],
                false,
                new SilentAuditNoteDto(false));
        }

        var validNewGoals = turnOutput.NewlyCompletedGoalIndexes
            .Where(idx => idx >= 0 && idx < scenario.GoalsPl.Count && !completedGoalIndexes.Contains(idx))
            .Distinct()
            .ToList();

        var ttsWaitSw = Stopwatch.StartNew();
        var (audioBytes, usedSpeculativeTts) = await ResolveSpeculativeAudioAsync(
            speculativeTtsTask,
            speculativeTtsText,
            assistantReplyEs,
            isOwner,
            ct);
        ttsWaitSw.Stop();

        LogRoleplayTurnPipeline(
            logger,
            input.AudioBytes.Length,
            geminiSw.ElapsedMilliseconds,
            ttsWaitSw.ElapsedMilliseconds,
            usedSpeculativeTts,
            totalSw.ElapsedMilliseconds);

        var auditNote = NormalizeSilentAuditNote(turnOutput.SilentAuditNote);

        if (!isOwner || ownerSession is null || ownerState is null)
        {
            return new RoleplayTurnResponse(
                userTranscript,
                assistantReplyEs,
                assistantReplyPl,
                Convert.ToBase64String(audioBytes),
                validNewGoals,
                turnOutput.ConversationShouldWrapUp,
                auditNote);
        }

        var now = DateTime.UtcNow;
        var mergedGoals = completedGoalIndexes.Concat(validNewGoals).Distinct().Order().ToList();
        ownerSession.ScenarioJson = JsonSerializer.Serialize(
            new StoredRoleplayState(scenario, mergedGoals),
            JsonOptions);

        db.Messages.Add(new Message
        {
            SessionId = ownerSession.Id,
            Role = "User",
            Transcript = userTranscript,
            AuditJson = auditNote is { HasError: true }
                ? JsonSerializer.Serialize(auditNote, JsonOptions)
                : null,
            CreatedAt = now
        });

        db.Messages.Add(new Message
        {
            SessionId = ownerSession.Id,
            Role = "Assistant",
            Transcript = assistantReplyEs,
            CreatedAt = now.AddMilliseconds(1)
        });

        if (auditNote is { HasError: true, CorrectForm.Length: > 0 })
        {
            await UpsertWeakSpotAsync(
                auditNote.Category ?? "vocabulary",
                auditNote.UserMistake ?? userTranscript,
                auditNote.CorrectForm,
                auditNote.ShortRulePl ?? "Zwróć uwagę na poprawną formę w języku hiszpańskim.",
                ct);
        }

        await db.SaveChangesAsync(ct);

        return new RoleplayTurnResponse(
            userTranscript,
            assistantReplyEs,
            assistantReplyPl,
            Convert.ToBase64String(audioBytes),
            validNewGoals,
            turnOutput.ConversationShouldWrapUp,
            auditNote);
    }

    public async Task<RoleplaySummaryDto> FinishRoleplayAsync(
        RoleplayFinishRequest request,
        bool isOwner,
        CancellationToken ct = default)
    {
        if (isOwner && request.SessionId is { } sessionId)
        {
            var session = await db.Sessions.FirstOrDefaultAsync(
                s => s.Id == sessionId && s.Mode == "Roleplay",
                ct);

            if (session is null)
            {
                throw new ServiceOperationException(StatusCodes.Status404NotFound, "Roleplay session not found.");
            }

            var messageAudits = await db.Messages
                .AsNoTracking()
                .Where(m => m.SessionId == session.Id && m.AuditJson != null)
                .OrderBy(m => m.Id)
                .Select(m => m.AuditJson!)
                .ToListAsync(ct);

            var notes = messageAudits
                .Select(DeserializeSilentAuditNote)
                .Where(parsed => parsed is { HasError: true })
                .Cast<SilentAuditNoteDto>()
                .ToList();

            var storedState = DeserializeStoredRoleplayState(session.ScenarioJson);
            var goalAudits = BuildGoalAuditList(storedState.Scenario.GoalsPl, storedState.CompletedGoalIndexes);
            var completedCount = goalAudits.Count(g => g.Completed);

            var summary = new RoleplaySummaryDto(
                session.Id,
                notes.Count,
                notes,
                completedCount,
                goalAudits.Count,
                goalAudits);
            session.Status = "Finished";
            session.SummaryJson = JsonSerializer.Serialize(summary, JsonOptions);
            await db.SaveChangesAsync(ct);

            return summary;
        }

        var sandboxNotes = (request.SandboxAuditNotes ?? [])
            .Select(NormalizeSilentAuditNote)
            .Where(n => n is { HasError: true })
            .Cast<SilentAuditNoteDto>()
            .ToList();

        var sandboxGoals = BuildGoalAuditList(
            request.SandboxGoalsPl ?? [],
            request.SandboxCompletedGoalIndexes ?? []);

        return new RoleplaySummaryDto(
            null,
            sandboxNotes.Count,
            sandboxNotes,
            sandboxGoals.Count(g => g.Completed),
            sandboxGoals.Count,
            sandboxGoals);
    }

    public async Task<DrillStartResponse> StartDrillAsync(
        DrillStartRequest request,
        bool isOwner,
        string clientIp,
        CancellationToken ct = default)
    {
        if (!isOwner)
        {
            await EnsureSandboxAvailableAsync(clientIp, ct);
        }

        var isEnglish = ResolveIsEnglish(isOwner, request.UiLang);
        var topic = await ResolveTopicAsync(request.TopicId, isOwner, ct);
        var localizedTitle = DemoSeeder.GetLocalizedDemoTitle(topic.Title, isEnglish);
        var (maxLevel, rawAllowedGrammar) = await GetGrammarGuardrailsAsync(isOwner, ct);
        var allowedGrammar = CompactAllowedGrammar(topic, rawAllowedGrammar);
        var activeWeakSpots = await GetActiveWeakSpotsAsync(isOwner, ct);
        var topicVocab = DeserializeList<VocabularyItemDto>(topic.VocabularyJson)
            .Take(MaxTopicVocabularyInPrompt)
            .ToList();

        var systemInstruction = BuildDrillStartPrompt(
            localizedTitle,
            topic.Level,
            maxLevel,
            allowedGrammar,
            topicVocab,
            activeWeakSpots,
            isEnglish);
        var batch = await geminiService.GenerateStructuredStreamingAsync<DrillBatchModelOutput>(
            GeminiTaskProfile.HeavyPlanning,
            systemInstruction,
            [new GeminiContentTurn("user", [GeminiInputPart.FromText(isEnglish ? "Generate EXACTLY 10 English-to-Spanish spoken translation drill items." : "Generate EXACTLY 10 Polish-to-Spanish spoken translation drill items.")])],
            GeminiSchemas.DrillBatchSchema,
            onPartialJsonUpdated: null,
            ct);

        var validWeakSpotIds = activeWeakSpots.Select(w => w.Id).ToHashSet();
        var normalizedItems = batch.Items
            .Take(10)
            .Select((item, idx) => new DrillItemDto(
                idx,
                item.PolishPrompt.Trim(),
                item.GrammarHintPl.Trim(),
                item.ReferenceSpanish.Trim(),
                item.TargetWeakSpotId is { } wsId && validWeakSpotIds.Contains(wsId) ? wsId : null))
            .ToList();

        if (!isOwner)
        {
            return new DrillStartResponse(null, topic.Id, localizedTitle, normalizedItems);
        }

        var drillSession = new Session
        {
            Id = Guid.NewGuid(),
            Mode = "VoiceDrill",
            TopicId = topic.Id,
            ScenarioJson = JsonSerializer.Serialize(
                new { topicTitle = topic.Title, items = normalizedItems },
                JsonOptions),
            Status = "Active",
            CreatedAt = DateTime.UtcNow
        };

        db.Sessions.Add(drillSession);
        await db.SaveChangesAsync(ct);

        return new DrillStartResponse(drillSession.Id, topic.Id, topic.Title, normalizedItems);
    }

    public async Task<DrillEvaluateResponse> EvaluateDrillAsync(
        DrillEvaluateInput input,
        bool isOwner,
        string clientIp,
        CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(input.PolishPrompt))
        {
            throw new ServiceOperationException(StatusCodes.Status400BadRequest, "polishPrompt is required.");
        }

        if (string.IsNullOrWhiteSpace(input.ReferenceSpanish))
        {
            throw new ServiceOperationException(StatusCodes.Status400BadRequest, "referenceSpanish is required.");
        }

        GeminiInputPart audioPart;
        try
        {
            audioPart = GeminiInputPart.FromAudio(input.AudioBytes, input.RawMimeType);
        }
        catch (ArgumentException ex)
        {
            throw new ServiceOperationException(StatusCodes.Status400BadRequest, ex.Message);
        }

        if (!isOwner)
        {
            var consumed = await quotaService.TryConsumeSandboxTurnAsync(clientIp, ct);
            if (!consumed)
            {
                throw new ServiceOperationException(
                    StatusCodes.Status429TooManyRequests,
                    "Daily Sandbox quota has been reached. Try again after midnight UTC.");
            }
        }

        var isEnglish = ResolveIsEnglish(isOwner, input.UiLang);
        var totalSw = Stopwatch.StartNew();
        var systemInstruction = BuildDrillEvaluatePrompt(isEnglish);
        var sourceLabel = isEnglish ? "EN" : "PL";
        var userPrompt =
            $"{sourceLabel}: \"{input.PolishPrompt.Trim()}\"\nREF_ES: \"{input.ReferenceSpanish.Trim()}\"\nEvaluate learner audio strictly in JSON.";

        // Trigger Azure TTS in parallel the millisecond userTranscript is non-empty and optimalSpanish closes in SSE.
        Task<byte[]>? speculativeTtsTask = null;
        string? speculativeTtsText = null;
        var geminiSw = Stopwatch.StartNew();
        var evaluation = await geminiService.GenerateStructuredStreamingAsync<DrillEvaluationModelOutput>(
            GeminiTaskProfile.FastEvaluation,
            systemInstruction,
            [new GeminiContentTurn("user", [GeminiInputPart.FromText(userPrompt), audioPart])],
            GeminiSchemas.DrillEvaluationSchema,
            partialJson =>
            {
                if (speculativeTtsTask is not null
                    || !TryExtractCompletedJsonStringField(partialJson, "userTranscript", out var rawTranscript)
                    || string.IsNullOrWhiteSpace(SanitizeUserTranscript(rawTranscript))
                    || !TryExtractCompletedJsonStringField(partialJson, "optimalSpanish", out var extractedOptimal)
                    || string.IsNullOrWhiteSpace(extractedOptimal))
                {
                    return;
                }

                speculativeTtsText = extractedOptimal.Trim();
                speculativeTtsTask = ttsService.SynthesizeMp3Async(
                    speculativeTtsText,
                    slow: false,
                    isOwner: isOwner,
                    ct);
            },
            ct);
        geminiSw.Stop();

        var userTranscript = SanitizeUserTranscript(evaluation.UserTranscript);

        // If the audio contained silence or no intelligible speech, prompt for a clean retry without penalizing score or WeakSpots.
        if (string.IsNullOrWhiteSpace(userTranscript))
        {
            ObserveFaultedTask(speculativeTtsTask);
            LogDrillEvaluateNoSpeech(
                logger,
                input.AudioBytes.Length,
                geminiSw.ElapsedMilliseconds,
                totalSw.ElapsedMilliseconds);

            return new DrillEvaluateResponse(
                string.Empty,
                "no_speech",
                string.Empty,
                string.Empty,
                isEnglish
                    ? "I didn't catch your voice. Try speaking this sentence again."
                    : "Nie usłyszałam Twojej wypowiedzi. Spróbuj nagrać to zdanie ponownie.",
                new GrammarCardDto(string.Empty, string.Empty),
                null);
        }

        var optimalSpanish = evaluation.OptimalSpanish.Trim();
        var ttsWaitSw = Stopwatch.StartNew();
        var (audioBytes, usedSpeculativeTts) = await ResolveSpeculativeAudioAsync(
            speculativeTtsTask,
            speculativeTtsText,
            optimalSpanish,
            isOwner,
            ct);
        ttsWaitSw.Stop();

        LogDrillEvaluatePipeline(
            logger,
            input.AudioBytes.Length,
            geminiSw.ElapsedMilliseconds,
            ttsWaitSw.ElapsedMilliseconds,
            usedSpeculativeTts,
            totalSw.ElapsedMilliseconds);

        var normalizedVerdict = evaluation.Verdict.Trim().ToLowerInvariant();
        var normalizedWeakSpot = NormalizeWeakSpotNote(evaluation.WeakSpot);

        var response = new DrillEvaluateResponse(
            userTranscript,
            normalizedVerdict,
            optimalSpanish,
            Convert.ToBase64String(audioBytes),
            evaluation.FeedbackPl.Trim(),
            evaluation.GrammarCard,
            normalizedWeakSpot);

        if (!isOwner)
        {
            return response;
        }

        var shouldSaveDb = false;

        if (normalizedWeakSpot is not null)
        {
            await UpsertWeakSpotAsync(
                normalizedWeakSpot.Category,
                normalizedWeakSpot.UserMistake,
                normalizedWeakSpot.CorrectForm,
                normalizedWeakSpot.ShortRulePl,
                ct);
            shouldSaveDb = true;
        }
        else if (normalizedVerdict == "perfect" && input.TargetWeakSpotId is { } targetWeakSpotId)
        {
            await IncrementWeakSpotStreakAsync(targetWeakSpotId, ct);
        }

        if (input.SessionId is { } drillSessionId)
        {
            var drillSession = await db.Sessions.FirstOrDefaultAsync(
                s => s.Id == drillSessionId && s.Mode == "VoiceDrill",
                ct);

            if (drillSession is not null)
            {
                var auditPayload = new StoredDrillEvaluationAudit(
                    input.PolishPrompt.Trim(),
                    normalizedVerdict,
                    optimalSpanish,
                    normalizedWeakSpot);

                db.Messages.Add(new Message
                {
                    SessionId = drillSession.Id,
                    Role = "User",
                    Transcript = response.UserTranscript,
                    AuditJson = JsonSerializer.Serialize(auditPayload, JsonOptions),
                    CreatedAt = DateTime.UtcNow
                });
                shouldSaveDb = true;

                if (input.IsLastItem)
                {
                    await db.SaveChangesAsync(ct);
                    await FinalizeDrillSessionAsync(drillSession, ct);
                    shouldSaveDb = false;
                }
            }
        }

        if (shouldSaveDb)
        {
            await db.SaveChangesAsync(ct);
        }

        return response;
    }

    public async Task<DrillSessionSummaryDto> FinishDrillAsync(
        DrillFinishRequest request,
        bool isOwner,
        CancellationToken ct = default)
    {
        if (!isOwner || request.SessionId is not { } sessionId)
        {
            return new DrillSessionSummaryDto(null, 0, 0, 0, 0, DateTime.UtcNow);
        }

        var session = await db.Sessions.FirstOrDefaultAsync(
            s => s.Id == sessionId && s.Mode == "VoiceDrill",
            ct);

        if (session is null)
        {
            throw new ServiceOperationException(StatusCodes.Status404NotFound, "VoiceDrill session not found.");
        }

        return await FinalizeDrillSessionAsync(session, ct);
    }

    private async Task EnsureSandboxAvailableAsync(string clientIp, CancellationToken ct)
    {
        var status = await quotaService.GetSandboxStatusAsync(clientIp, ct);
        if (!status.IsSandboxAvailable)
        {
            throw new ServiceOperationException(
                StatusCodes.Status429TooManyRequests,
                "Daily Sandbox quota has been reached. Try again after midnight UTC.");
        }
    }

    private async Task<Topic> ResolveTopicAsync(int? topicId, bool isOwner, CancellationToken ct)
    {
        var query = db.Topics.AsNoTracking();
        if (!isOwner)
        {
            query = query.Where(t => t.IsDemoSeed);
        }

        if (topicId is { } id)
        {
            var selected = await query.FirstOrDefaultAsync(t => t.Id == id, ct);
            return selected ?? throw new ServiceOperationException(
                StatusCodes.Status404NotFound,
                "Requested topic was not found.");
        }

        var availableTopics = await query.ToListAsync(ct);
        if (availableTopics.Count == 0)
        {
            throw new ServiceOperationException(StatusCodes.Status404NotFound, "No study topics are available.");
        }

        if (!isOwner)
        {
            return availableTopics[Random.Shared.Next(availableTopics.Count)];
        }

        var ownerTopics = availableTopics.Where(t => !t.IsDemoSeed).ToList();
        return ownerTopics.Count > 0
            ? ownerTopics[Random.Shared.Next(ownerTopics.Count)]
            : availableTopics[Random.Shared.Next(availableTopics.Count)];
    }

    private async Task<(string MaxLevel, List<string> AllowedGrammar)> GetGrammarGuardrailsAsync(
        bool isOwner,
        CancellationToken ct)
    {
        if (isOwner)
        {
            var profile = await db.LearnerProfiles.AsNoTracking().FirstOrDefaultAsync(p => p.Id == 1, ct);
            if (profile is not null)
            {
                var grammar = DeserializeList<string>(profile.AllowedGrammarJson);
                if (grammar.Count > 0)
                {
                    return (profile.MaxLevel, grammar);
                }
            }
        }

        var demoTopics = await db.Topics
            .AsNoTracking()
            .Where(t => t.IsDemoSeed)
            .ToListAsync(ct);

        var demoGrammar = demoTopics
            .SelectMany(t => DeserializeList<string>(t.GrammarFocusJson))
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToList();

        return ("A2", demoGrammar);
    }

    private async Task<List<WeakSpot>> GetActiveWeakSpotsAsync(bool isOwner, CancellationToken ct)
    {
        if (!isOwner)
        {
            return [];
        }

        return await db.WeakSpots
            .AsNoTracking()
            .Where(w => !w.Mastered)
            .OrderByDescending(w => w.ErrorCount)
            .ThenByDescending(w => w.LastSeenAt)
            .Take(MaxActiveWeakSpotsInPrompt)
            .ToListAsync(ct);
    }

    private async Task IncrementWeakSpotStreakAsync(int targetWeakSpotId, CancellationToken ct)
    {
        var tracked = await db.WeakSpots.FirstOrDefaultAsync(w => w.Id == targetWeakSpotId, ct);
        if (tracked is null)
        {
            return;
        }

        tracked.CorrectStreak++;
        tracked.LastSeenAt = DateTime.UtcNow;
        if (tracked.CorrectStreak >= 2)
        {
            tracked.Mastered = true;
        }

        await db.SaveChangesAsync(ct);
    }

    private async Task UpsertWeakSpotAsync(
        string category,
        string userMistake,
        string correctForm,
        string shortRulePl,
        CancellationToken ct)
    {
        var normalizedCategory = NormalizeCategory(category);
        var trimmedCorrect = correctForm.Trim();
        var trimmedMistake = userMistake.Trim();
        var trimmedRule = shortRulePl.Trim();

        if (trimmedCorrect.Length == 0)
        {
            return;
        }

        var existingList = await db.WeakSpots
            .Where(w => w.Category == normalizedCategory)
            .ToListAsync(ct);

        var existing = existingList.FirstOrDefault(w =>
            string.Equals(w.CorrectForm, trimmedCorrect, StringComparison.OrdinalIgnoreCase));

        if (existing is not null)
        {
            existing.ErrorCount++;
            existing.CorrectStreak = 0;
            existing.Mastered = false;
            existing.UserMistake = trimmedMistake;
            existing.ShortRulePl = trimmedRule;
            existing.LastSeenAt = DateTime.UtcNow;
            return;
        }

        db.WeakSpots.Add(new WeakSpot
        {
            Category = normalizedCategory,
            UserMistake = trimmedMistake,
            CorrectForm = trimmedCorrect,
            ShortRulePl = trimmedRule,
            ErrorCount = 1,
            CorrectStreak = 0,
            Mastered = false,
            LastSeenAt = DateTime.UtcNow
        });
    }

    // Owner Vault is strictly Polish; only Public Sandbox supports switching UI/prompt language to English.
    private static bool ResolveIsEnglish(bool isOwner, string? uiLang)
    {
        return !isOwner && string.Equals(uiLang?.Trim(), "en", StringComparison.OrdinalIgnoreCase);
    }

    private static string BuildRoleplayStartPrompt(
        string topicTitle,
        string topicLevel,
        string maxLevel,
        IReadOnlyList<string> allowedGrammar,
        IReadOnlyList<VocabularyItemDto> vocab,
        List<WeakSpot> weakSpots,
        bool isEnglish)
    {
        var lang = isEnglish ? "English" : "Polish";
        var roleExample = isEnglish
            ? "'Receptionist at a small hotel in Seville'"
            : "'Recepcjonistka w małym hotelu w Sewilli'";

        var sb = new StringBuilder();
        sb.AppendLine(CultureInfo.InvariantCulture, $"You design compact, practical European Spanish (es-ES) speaking roleplay scenarios for an {lang}-speaking learner.");
        sb.AppendLine(CultureInfo.InvariantCulture, $"TOPIC: {topicTitle} (Level: {topicLevel})");
        sb.AppendLine(CultureInfo.InvariantCulture, $"MAX_LEVEL: {maxLevel}");
        sb.AppendLine(CultureInfo.InvariantCulture, $"ALLOWED_GRAMMAR: {string.Join(", ", allowedGrammar)}");
        sb.AppendLine("FORBIDDEN: NEVER use vocabulary or grammar above level A2. Do NOT use Pluscuamperfecto, complex subjunctive clauses (unless explicitly in ALLOWED_GRAMMAR), or obscure idioms.");
        sb.AppendLine(CultureInfo.InvariantCulture, $"TOPIC_VOCABULARY: {FormatVocabulary(vocab)}");

        if (weakSpots.Count > 0)
        {
            sb.AppendLine(CultureInfo.InvariantCulture, $"ACTIVE_WEAKSPOTS_TO_ELICIT: {FormatWeakSpots(weakSpots)}");
        }

        sb.AppendLine("REQUIREMENTS:");
        sb.AppendLine(CultureInfo.InvariantCulture, $"- scenarioTitlePl: short, vivid {lang} title.");
        sb.AppendLine(CultureInfo.InvariantCulture, $"- settingPl: 1-2 sentences describing the situation in {lang}.");
        sb.AppendLine(CultureInfo.InvariantCulture, $"- aiRole: persona in {lang} (e.g. {roleExample}).");
        sb.AppendLine(CultureInfo.InvariantCulture, $"- goalsPl: array of EXACTLY 3 concrete, actionable speaking tasks for the LEARNER to initiate in {lang}.");
        sb.AppendLine("- openingLineEs: 1 short, natural European Spanish greeting spoken by the AI persona to start the conversation without fulfilling or giving away any of the 3 learner goals.");
        sb.AppendLine(CultureInfo.InvariantCulture, $"- openingLinePl: natural, concise {lang} translation of openingLineEs.");
        sb.AppendLine(CultureInfo.InvariantCulture, $"- Keep every {lang} field 100% pure {lang} (no mixed English/Polish borrowings). Do NOT use emojis anywhere.");
        return sb.ToString();
    }

    private static string BuildRoleplayTurnPrompt(
        RoleplayScenarioDto scenario,
        IReadOnlyCollection<int> completedGoalIndexes,
        string maxLevel,
        IReadOnlyList<string> allowedGrammar,
        IReadOnlyList<VocabularyItemDto> vocab,
        List<WeakSpot> weakSpots,
        bool isEnglish)
    {
        var lang = isEnglish ? "English" : "Polish";
        var sb = new StringBuilder();
        sb.AppendLine(CultureInfo.InvariantCulture, $"Live European Spanish (es-ES) roleplay with an {lang}-speaking A1-A2 learner.");
        sb.AppendLine(CultureInfo.InvariantCulture, $"ROLE: {scenario.AiRole} | SCENE: {scenario.ScenarioTitlePl} - {scenario.SettingPl}");
        sb.AppendLine(CultureInfo.InvariantCulture, $"MAX_LEVEL: {maxLevel} | ALLOWED: {string.Join(", ", allowedGrammar)}");
        sb.AppendLine(CultureInfo.InvariantCulture, $"VOCAB: {FormatVocabulary(vocab)}");

        if (weakSpots.Count > 0)
        {
            sb.AppendLine(CultureInfo.InvariantCulture, $"WEAKSPOTS: {FormatWeakSpots(weakSpots)}");
        }

        sb.AppendLine("GOALS (LEARNER TASKS):");
        for (var i = 0; i < scenario.GoalsPl.Count; i++)
        {
            var status = completedGoalIndexes.Contains(i) ? "[DONE]" : "[TODO]";
            sb.AppendLine(CultureInfo.InvariantCulture, $" {i}:{status} {scenario.GoalsPl[i]}");
        }

        sb.AppendLine("GOAL_COMPLETION_RULE: Add a [TODO] index to newlyCompletedGoalIndexes STRICTLY AND EXCLUSIVELY if the LEARNER explicitly stated or accomplished that goal in their own spoken userTranscript in THIS turn. NEVER mark a goal done because the assistant (assistantReplyEs or earlier model messages) mentioned, offered, or anticipated it. Never fulfill remaining [TODO] goals on the learner's behalf. When in doubt, leave newlyCompletedGoalIndexes empty [].");
        sb.AppendLine(CultureInfo.InvariantCulture, $"RULES: Stay strictly <=A2, never lecture in assistantReplyEs (1-2 short natural es-ES sentences). Put concise pure {lang} translation in assistantReplyPl (no English/Polish mixing). Transcribe ONLY the learner's latest Spanish audio verbatim into userTranscript (empty string if silent/unintelligible, never echo prompt text). Log actual Spanish errors silently in silentAuditNote (hasError=true + short pure {lang} rule in shortRulePl). Set conversationShouldWrapUp=true ONLY when all goals are done (existing [DONE] + newly completed by the learner). No emojis.");
        return sb.ToString();
    }

    private static string BuildDrillStartPrompt(
        string topicTitle,
        string topicLevel,
        string maxLevel,
        IReadOnlyList<string> allowedGrammar,
        IReadOnlyList<VocabularyItemDto> vocab,
        List<WeakSpot> weakSpots,
        bool isEnglish)
    {
        var lang = isEnglish ? "English" : "Polish";
        var sb = new StringBuilder();
        sb.AppendLine(CultureInfo.InvariantCulture, $"You create spoken {lang}-to-Spanish translation drills (European Spanish es-ES) for an {lang}-speaking A1-A2 learner.");
        sb.AppendLine(CultureInfo.InvariantCulture, $"TOPIC: {topicTitle} (Level: {topicLevel})");
        sb.AppendLine(CultureInfo.InvariantCulture, $"MAX_LEVEL: {maxLevel}");
        sb.AppendLine(CultureInfo.InvariantCulture, $"ALLOWED_GRAMMAR: {string.Join(", ", allowedGrammar)}");
        sb.AppendLine("FORBIDDEN: NEVER require grammar or vocabulary above level A2 unless explicitly listed in ALLOWED_GRAMMAR.");
        sb.AppendLine(CultureInfo.InvariantCulture, $"TOPIC_VOCABULARY: {FormatVocabulary(vocab)}");

        if (weakSpots.Count > 0)
        {
            sb.AppendLine("ACTIVE_WEAKSPOTS (include 2-3 sentences specifically practicing these and set targetWeakSpotId to the matching integer ID):");
            foreach (var ws in weakSpots)
            {
                sb.AppendLine(CultureInfo.InvariantCulture, $"  ID={ws.Id}: category={ws.Category}, mistake='{ws.UserMistake}', correct='{ws.CorrectForm}'");
            }
        }

        sb.AppendLine(CultureInfo.InvariantCulture, $"Generate EXACTLY 10 natural, practical everyday {lang} sentences (short to medium length, suitable for speaking aloud in 1 breath).");
        sb.AppendLine(CultureInfo.InvariantCulture, $"Each item must have sequential index (0..9), polishPrompt (written strictly in pure {lang} without English/Polish mixing), short grammarHintPl (canonical Spanish grammar term or pure {lang}, e.g. 'Pretérito Indefinido: ir'), and 100% grammatically correct European Spanish referenceSpanish with full diacritics.");
        sb.AppendLine("Do NOT use emojis anywhere.");
        return sb.ToString();
    }

    private static string BuildDrillEvaluatePrompt(bool isEnglish)
    {
        var lang = isEnglish ? "English" : "Polish";
        var feminineRule = isEnglish
            ? string.Empty
            : " You are Lucia (female): whenever using first-person singular in Polish, ALWAYS use feminine verb forms (e.g. 'Usłyszałam', 'Poprawiłam', 'Zauważyłam', NEVER masculine).";
        return $"""
               You are Lucia, an encouraging yet linguistically strict female European Spanish (es-ES) speaking coach evaluating an {lang}-speaking A1-A2 learner's spoken translation from audio.{feminineRule}

               RULES:
               1. Listen directly to the audio and transcribe exactly what the learner said in Spanish into userTranscript (preserving actual grammar/article mistakes). If the audio contains only silence, background noise, or no intelligible speech, set userTranscript to an empty string "" and weakSpot to null.
               2. Grade into verdict:
                  - "perfect": grammatically correct and natural translation (even if it uses a valid synonym differing slightly from referenceSpanish).
                  - "almost": understandable and mostly right, with a minor error (wrong article/gender, slight conjugation slip, missing preposition, minor accent/stress issue).
                  - "incorrect": wrong meaning, major conjugation/structure error, incomplete, or unintelligible.
               3. optimalSpanish: provide the cleanest, natural European Spanish (es-ES) sentence with proper diacritics (this text will be synthesized by TTS).
               4. feedbackPl: concise 1-2 sentence {lang} feedback explaining what was good or what needs fixing.
               5. grammarCard: concise contextual micro-card with title (in {lang} or canonical Spanish grammar term), shortExplanationPl (1-2 sentences in {lang}), and conjugationOrPattern (compact conjugation or structure pattern).
               6. weakSpot: if verdict is "almost" or "incorrect", populate weakSpot (category, userMistake, correctForm, shortRulePl in pure {lang}). If verdict is "perfect", set weakSpot to null.
               7. Keep all {lang} explanations 100% pure {lang} (no mixed Polish/English words, except Spanish grammar terms or Spanish examples). Do NOT use emojis anywhere.
               """;
    }

    private static List<GeminiContentTurn> BuildRoleplayTurnContents(
        List<RoleplayHistoryMessageDto> history,
        GeminiInputPart audioPart)
    {
        var turns = history
            .Select(message =>
            {
                var role = string.Equals(message.Role, "User", StringComparison.OrdinalIgnoreCase)
                    ? "user"
                    : "model";
                return new GeminiContentTurn(role, [GeminiInputPart.FromText(message.Transcript)]);
            })
            .ToList();

        // Send solely the audio clip in the latest user turn so Gemini never echoes English instruction text into userTranscript.
        turns.Add(new GeminiContentTurn("user", [audioPart]));

        return turns;
    }

    private static List<string> CompactAllowedGrammar(Topic topic, IReadOnlyList<string> profileGrammar)
    {
        var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        List<string> result =
        [
            .. DeserializeList<string>(topic.GrammarFocusJson)
                .Select(item => item.Trim())
                .Where(trimmed => trimmed.Length > 0 && seen.Add(trimmed))
        ];

        // Prioritize concise canonical grammar names from LearnerProfile to keep per-turn prompts compact and fast.
        foreach (var item in profileGrammar.OrderBy(g => g.Length))
        {
            if (result.Count >= MaxAllowedGrammarInPrompt)
            {
                break;
            }

            var trimmed = item.Trim();
            if (trimmed.Length is > 0 and <= 48 && seen.Add(trimmed))
            {
                result.Add(trimmed);
            }
        }

        return result;
    }

    private static List<RoleplayGoalAuditDto> BuildGoalAuditList(
        IReadOnlyList<string> goalsPl,
        IReadOnlyCollection<int> completedIndexes)
    {
        return [.. goalsPl.Select((goal, index) => new RoleplayGoalAuditDto(goal, completedIndexes.Contains(index)))];
    }

    private async Task<(byte[] AudioBytes, bool UsedSpeculative)> ResolveSpeculativeAudioAsync(
        Task<byte[]>? speculativeTask,
        string? speculativeText,
        string finalSpanishText,
        bool isOwner,
        CancellationToken ct)
    {
        if (speculativeTask is not null
            && string.Equals(speculativeText, finalSpanishText, StringComparison.Ordinal))
        {
            return (await speculativeTask, true);
        }

        ObserveFaultedTask(speculativeTask);
        var fresh = await ttsService.SynthesizeMp3Async(finalSpanishText, slow: false, isOwner: isOwner, ct);
        return (fresh, false);
    }

    private static void ObserveFaultedTask(Task? task)
    {
        if (task is not null)
        {
            _ = task.ContinueWith(
                static t => _ = t.Exception,
                CancellationToken.None,
                TaskContinuationOptions.OnlyOnFaulted | TaskContinuationOptions.ExecuteSynchronously,
                TaskScheduler.Default);
        }
    }

    // Extracts a completed, properly unescaped JSON string property from an incremental SSE JSON buffer.
    private static bool TryExtractCompletedJsonStringField(string partialJson, string propertyName, out string value)
    {
        value = string.Empty;
        var keyToken = $"\"{propertyName}\"";
        var keyIndex = partialJson.IndexOf(keyToken, StringComparison.Ordinal);
        if (keyIndex < 0)
        {
            return false;
        }

        var idx = keyIndex + keyToken.Length;
        while (idx < partialJson.Length && char.IsWhiteSpace(partialJson[idx]))
        {
            idx++;
        }

        if (idx >= partialJson.Length || partialJson[idx] != ':')
        {
            return false;
        }

        idx++;
        while (idx < partialJson.Length && char.IsWhiteSpace(partialJson[idx]))
        {
            idx++;
        }

        if (idx >= partialJson.Length || partialJson[idx] != '"')
        {
            return false;
        }

        var valueStart = idx;
        idx++;
        var escaped = false;
        while (idx < partialJson.Length)
        {
            var ch = partialJson[idx];
            if (escaped)
            {
                escaped = false;
                idx++;
                continue;
            }

            switch (ch)
            {
                case '\\':
                    escaped = true;
                    break;
                case '"':
                {
                    var rawQuoted = partialJson[valueStart..(idx + 1)];
                    try
                    {
                        value = JsonSerializer.Deserialize<string>(rawQuoted) ?? string.Empty;
                        return true;
                    }
                    catch (JsonException)
                    {
                        return false;
                    }
                }
            }

            idx++;
        }

        return false;
    }

    private static string SanitizeUserTranscript(string? transcript)
    {
        var trimmed = transcript?.Trim() ?? string.Empty;
        if (trimmed.Length == 0
            || trimmed.Contains("silentAuditNote", StringComparison.OrdinalIgnoreCase)
            || trimmed.Contains("Respond in character", StringComparison.OrdinalIgnoreCase))
        {
            return string.Empty;
        }

        var normalized = trimmed.Trim('(', ')', '[', ']', '.', ' ', '!');
        if (normalized.Equals("silence", StringComparison.OrdinalIgnoreCase)
            || normalized.Equals("no speech", StringComparison.OrdinalIgnoreCase)
            || normalized.Equals("inaudible", StringComparison.OrdinalIgnoreCase)
            || normalized.Equals("unintelligible", StringComparison.OrdinalIgnoreCase)
            || normalized.Equals("cisza", StringComparison.OrdinalIgnoreCase)
            || normalized.Equals("brak mowy", StringComparison.OrdinalIgnoreCase))
        {
            return string.Empty;
        }

        return trimmed;
    }

    private static string FormatVocabulary(IReadOnlyList<VocabularyItemDto> vocab)
    {
        return vocab.Count == 0
            ? "general A1-A2 everyday vocabulary"
            : string.Join("; ", vocab.Select(v => $"{v.Es} ({v.Pl})"));
    }

    private static string FormatWeakSpots(IReadOnlyList<WeakSpot> weakSpots)
    {
        return string.Join("; ", weakSpots.Select(w => $"{w.Category}: '{w.UserMistake}' -> '{w.CorrectForm}'"));
    }

    private static StoredRoleplayState DeserializeStoredRoleplayState(string json)
    {
        var parsed = JsonSerializer.Deserialize<StoredRoleplayState>(json, JsonOptions);
        return parsed ?? throw new ServiceOperationException(
            StatusCodes.Status500InternalServerError,
            "Stored roleplay scenario state is corrupted.");
    }

    private static SilentAuditNoteDto? DeserializeSilentAuditNote(string json)
    {
        try
        {
            return JsonSerializer.Deserialize<SilentAuditNoteDto>(json, JsonOptions);
        }
        catch (JsonException)
        {
            return null;
        }
    }

    private static SilentAuditNoteDto? NormalizeSilentAuditNote(SilentAuditNoteDto? note)
    {
        if (note is null)
        {
            return null;
        }

        return !note.HasError
            ? new SilentAuditNoteDto(false)
            : new SilentAuditNoteDto(
                true,
                NormalizeCategory(note.Category),
                note.UserMistake?.Trim(),
                note.CorrectForm?.Trim(),
                note.ShortRulePl?.Trim());
    }

    private static WeakSpotNoteDto? NormalizeWeakSpotNote(WeakSpotNoteDto? note)
    {
        if (note is null || string.IsNullOrWhiteSpace(note.CorrectForm))
        {
            return null;
        }

        return new WeakSpotNoteDto(
            NormalizeCategory(note.Category),
            note.UserMistake.Trim(),
            note.CorrectForm.Trim(),
            note.ShortRulePl.Trim());
    }

    private static string NormalizeCategory(string? category)
    {
        return category?.Trim().ToLowerInvariant() switch
        {
            "article" => "article",
            "conjugation" => "conjugation",
            "preposition" => "preposition",
            "accent" => "accent",
            "vocabulary" => "vocabulary",
            "word_order" => "word_order",
            _ => "vocabulary"
        };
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

    private async Task<DrillSessionSummaryDto> FinalizeDrillSessionAsync(Session session, CancellationToken ct)
    {
        var auditJsons = await db.Messages
            .AsNoTracking()
            .Where(m => m.SessionId == session.Id && m.AuditJson != null)
            .Select(m => m.AuditJson!)
            .ToListAsync(ct);

        var perfectCount = 0;
        var almostCount = 0;
        var incorrectCount = 0;

        foreach (var raw in auditJsons)
        {
            try
            {
                var parsed = JsonSerializer.Deserialize<StoredDrillEvaluationAudit>(raw, JsonOptions);
                switch (parsed?.Verdict)
                {
                    case "perfect":
                        perfectCount++;
                        break;
                    case "almost":
                        almostCount++;
                        break;
                    case "incorrect":
                        incorrectCount++;
                        break;
                }
            }
            catch (JsonException)
            {
                // Ignore malformed historical audit rows cleanly.
            }
        }

        var summary = new DrillSessionSummaryDto(
            session.Id,
            perfectCount + almostCount + incorrectCount,
            perfectCount,
            almostCount,
            incorrectCount,
            DateTime.UtcNow);

        session.Status = "Finished";
        session.SummaryJson = JsonSerializer.Serialize(summary, JsonOptions);
        await db.SaveChangesAsync(ct);
        return summary;
    }

    private sealed record StoredRoleplayState(
        RoleplayScenarioDto Scenario,
        List<int> CompletedGoalIndexes);

    private sealed record StoredDrillEvaluationAudit(
        string PolishPrompt,
        string Verdict,
        string OptimalSpanish,
        WeakSpotNoteDto? WeakSpot);

    [LoggerMessage(
        Level = LogLevel.Information,
        Message = "RoleplayStart pipeline: geminiMs={GeminiMs}, ttsWaitMs={TtsWaitMs}, speculativeTts={Speculative}, totalMs={TotalMs}")]
    private static partial void LogRoleplayStartPipeline(
        ILogger logger,
        long geminiMs,
        long ttsWaitMs,
        bool speculative,
        long totalMs);

    [LoggerMessage(
        Level = LogLevel.Information,
        Message = "RoleplayTurn no_speech: audioBytes={AudioBytes}, geminiMs={GeminiMs}, totalMs={TotalMs}")]
    private static partial void LogRoleplayTurnNoSpeech(
        ILogger logger,
        int audioBytes,
        long geminiMs,
        long totalMs);

    [LoggerMessage(
        Level = LogLevel.Information,
        Message = "RoleplayTurn pipeline: audioBytes={AudioBytes}, geminiMs={GeminiMs}, ttsWaitMs={TtsWaitMs}, speculativeTts={Speculative}, totalMs={TotalMs}")]
    private static partial void LogRoleplayTurnPipeline(
        ILogger logger,
        int audioBytes,
        long geminiMs,
        long ttsWaitMs,
        bool speculative,
        long totalMs);

    [LoggerMessage(
        Level = LogLevel.Information,
        Message = "DrillEvaluate no_speech: audioBytes={AudioBytes}, geminiMs={GeminiMs}, totalMs={TotalMs}")]
    private static partial void LogDrillEvaluateNoSpeech(
        ILogger logger,
        int audioBytes,
        long geminiMs,
        long totalMs);

    [LoggerMessage(
        Level = LogLevel.Information,
        Message = "DrillEvaluate pipeline: audioBytes={AudioBytes}, geminiMs={GeminiMs}, ttsWaitMs={TtsWaitMs}, speculativeTts={Speculative}, totalMs={TotalMs}")]
    private static partial void LogDrillEvaluatePipeline(
        ILogger logger,
        int audioBytes,
        long geminiMs,
        long ttsWaitMs,
        bool speculative,
        long totalMs);
}
