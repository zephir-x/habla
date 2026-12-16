using System.Text;
using System.Text.Json;
using Habla.Api.Data;
using Habla.Api.Data.Entities;
using Habla.Api.Models;
using Habla.Api.Services.Interfaces;
using Microsoft.EntityFrameworkCore;

namespace Habla.Api.Services;

// Implements Roleplay (Dual-Loop) and Voice Drill pipelines with strict Owner/Sandbox data isolation.
public sealed class SessionService(
    AppDbContext db,
    IGeminiService geminiService,
    ITtsService ttsService,
    IQuotaService quotaService) : ISessionService
{
    private const int MaxRoleplayContextMessages = 8;
    private const int MaxTopicVocabularyInPrompt = 20;
    private const int MaxActiveWeakSpotsInPrompt = 3;
    private const int MaxAllowedGrammarInPrompt = 24;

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
        if (!isOwner)
        {
            await EnsureSandboxAvailableAsync(clientIp, ct);
        }

        var topic = await ResolveTopicAsync(request.TopicId, isOwner, ct);
        var (maxLevel, rawAllowedGrammar) = await GetGrammarGuardrailsAsync(isOwner, ct);
        var allowedGrammar = CompactAllowedGrammar(topic, rawAllowedGrammar);
        var activeWeakSpots = await GetActiveWeakSpotsAsync(isOwner, ct);
        var topicVocab = DeserializeList<VocabularyItemDto>(topic.VocabularyJson)
            .Take(MaxTopicVocabularyInPrompt)
            .ToList();

        var systemInstruction = BuildRoleplayStartPrompt(topic, maxLevel, allowedGrammar, topicVocab, activeWeakSpots);
        var scenario = await geminiService.GenerateStructuredAsync<RoleplayScenarioDto>(
            GeminiTaskProfile.HeavyPlanning,
            systemInstruction,
            [new GeminiContentTurn("user", [GeminiInputPart.FromText("Generate the Spanish roleplay scenario card now.")])],
            GeminiSchemas.RoleplayScenarioSchema,
            ct);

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

        var openingAudio = await ttsService.SynthesizeMp3Async(
            normalizedScenario.OpeningLineEs,
            slow: false,
            isOwner: isOwner,
            ct);

        if (!isOwner)
        {
            return new RoleplayStartResponse(
                null,
                topic.Id,
                topic.Title,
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
            activeWeakSpots);

        var contents = BuildRoleplayTurnContents(recentHistory, audioPart);
        var turnOutput = await geminiService.GenerateStructuredAsync<RoleplayTurnModelOutput>(
            GeminiTaskProfile.FastTurn,
            systemInstruction,
            contents,
            GeminiSchemas.RoleplayTurnSchema,
            ct);

        var assistantReplyEs = turnOutput.AssistantReplyEs.Trim();
        var assistantReplyPl = string.IsNullOrWhiteSpace(turnOutput.AssistantReplyPl)
            ? string.Empty
            : turnOutput.AssistantReplyPl.Trim();
        var userTranscript = SanitizeUserTranscript(turnOutput.UserTranscript);
        var validNewGoals = turnOutput.NewlyCompletedGoalIndexes
            .Where(idx => idx >= 0 && idx < scenario.GoalsPl.Count && !completedGoalIndexes.Contains(idx))
            .Distinct()
            .ToList();

        var audioBytes = await ttsService.SynthesizeMp3Async(
            assistantReplyEs,
            slow: false,
            isOwner: isOwner,
            ct);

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

        var topic = await ResolveTopicAsync(request.TopicId, isOwner, ct);
        var (maxLevel, rawAllowedGrammar) = await GetGrammarGuardrailsAsync(isOwner, ct);
        var allowedGrammar = CompactAllowedGrammar(topic, rawAllowedGrammar);
        var activeWeakSpots = await GetActiveWeakSpotsAsync(isOwner, ct);
        var topicVocab = DeserializeList<VocabularyItemDto>(topic.VocabularyJson)
            .Take(MaxTopicVocabularyInPrompt)
            .ToList();

        var systemInstruction = BuildDrillStartPrompt(topic, maxLevel, allowedGrammar, topicVocab, activeWeakSpots);
        var batch = await geminiService.GenerateStructuredAsync<DrillBatchModelOutput>(
            GeminiTaskProfile.HeavyPlanning,
            systemInstruction,
            [new GeminiContentTurn("user", [GeminiInputPart.FromText("Generate 8-10 Polish-to-Spanish spoken translation drill items.")])],
            GeminiSchemas.DrillBatchSchema,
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
            return new DrillStartResponse(null, topic.Id, topic.Title, normalizedItems);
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

        var systemInstruction = BuildDrillEvaluatePrompt();
        var userPrompt =
            $"Polish prompt to translate: \"{input.PolishPrompt.Trim()}\"\nReference European Spanish answer: \"{input.ReferenceSpanish.Trim()}\"\nEvaluate the learner's spoken Spanish audio clip strictly and return JSON.";

        var evaluation = await geminiService.GenerateStructuredAsync<DrillEvaluationModelOutput>(
            GeminiTaskProfile.FastEvaluation,
            systemInstruction,
            [new GeminiContentTurn("user", [GeminiInputPart.FromText(userPrompt), audioPart])],
            GeminiSchemas.DrillEvaluationSchema,
            ct);

        var optimalSpanish = evaluation.OptimalSpanish.Trim();
        var audioBytes = await ttsService.SynthesizeMp3Async(
            optimalSpanish,
            slow: false,
            isOwner: isOwner,
            ct);

        var normalizedVerdict = evaluation.Verdict.Trim().ToLowerInvariant();
        var normalizedWeakSpot = NormalizeWeakSpotNote(evaluation.WeakSpot);

        var response = new DrillEvaluateResponse(
            evaluation.UserTranscript.Trim(),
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

    private static string BuildRoleplayStartPrompt(
        Topic topic,
        string maxLevel,
        IReadOnlyList<string> allowedGrammar,
        IReadOnlyList<VocabularyItemDto> vocab,
        List<WeakSpot> weakSpots)
    {
        var sb = new StringBuilder();
        sb.AppendLine("You design compact, practical European Spanish (es-ES) speaking roleplay scenarios for a Polish learner.");
        sb.AppendLine($"TOPIC: {topic.Title} (Level: {topic.Level})");
        sb.AppendLine($"MAX_LEVEL: {maxLevel}");
        sb.AppendLine($"ALLOWED_GRAMMAR: {string.Join(", ", allowedGrammar)}");
        sb.AppendLine("FORBIDDEN: NEVER use vocabulary or grammar above level A2. Do NOT use Pluscuamperfecto, complex subjunctive clauses (unless explicitly in ALLOWED_GRAMMAR), or obscure idioms.");
        sb.AppendLine($"TOPIC_VOCABULARY: {FormatVocabulary(vocab)}");

        if (weakSpots.Count > 0)
        {
            sb.AppendLine($"ACTIVE_WEAKSPOTS_TO_ELICIT: {FormatWeakSpots(weakSpots)}");
        }

        sb.AppendLine("REQUIREMENTS:");
        sb.AppendLine("- scenarioTitlePl: short, vivid Polish title.");
        sb.AppendLine("- settingPl: 1-2 sentences describing the situation in Polish.");
        sb.AppendLine("- aiRole: persona in Polish (e.g. 'Recepcjonistka w małym hotelu w Sewilli').");
        sb.AppendLine("- goalsPl: array of EXACTLY 3 concrete, actionable mission goals in Polish.");
        sb.AppendLine("- openingLineEs: 1 short, natural European Spanish greeting spoken by the AI persona to start the conversation.");
        sb.AppendLine("- openingLinePl: natural, concise Polish translation of openingLineEs.");
        sb.AppendLine("- Do NOT use emojis anywhere.");
        return sb.ToString();
    }

    private static string BuildRoleplayTurnPrompt(
        RoleplayScenarioDto scenario,
        IReadOnlyCollection<int> completedGoalIndexes,
        string maxLevel,
        IReadOnlyList<string> allowedGrammar,
        IReadOnlyList<VocabularyItemDto> vocab,
        List<WeakSpot> weakSpots)
    {
        var sb = new StringBuilder();
        sb.AppendLine("You are roleplaying a live spoken European Spanish (es-ES) conversation with a Polish learner.");
        sb.AppendLine($"PERSONA (aiRole): {scenario.AiRole}");
        sb.AppendLine($"SCENARIO: {scenario.ScenarioTitlePl} - {scenario.SettingPl}");
        sb.AppendLine($"MAX_LEVEL: {maxLevel}");
        sb.AppendLine($"ALLOWED_GRAMMAR: {string.Join(", ", allowedGrammar)}");
        sb.AppendLine("FORBIDDEN: NEVER use vocabulary or grammar above level A2. Do NOT use Pluscuamperfecto, complex subjunctive clauses (unless explicitly in ALLOWED_GRAMMAR), or obscure idioms. Keep every reply to 1-2 short, natural Spanish sentences.");
        sb.AppendLine($"TOPIC_VOCABULARY: {FormatVocabulary(vocab)}");

        if (weakSpots.Count > 0)
        {
            sb.AppendLine($"ACTIVE_WEAKSPOTS (subtly elicit when natural): {FormatWeakSpots(weakSpots)}");
        }

        sb.AppendLine("GOALS (0-based indexes):");
        for (var i = 0; i < scenario.GoalsPl.Count; i++)
        {
            var status = completedGoalIndexes.Contains(i) ? "[COMPLETED]" : "[PENDING]";
            sb.AppendLine($"  {i}: {status} {scenario.GoalsPl[i]}");
        }

        sb.AppendLine("DUAL_LOOP_RULE: During the conversation reply (assistantReplyEs), stay strictly in character and NEVER interrupt to lecture about grammar unless the user's utterance is completely unintelligible. Also provide a natural, concise Polish translation of assistantReplyEs in assistantReplyPl. Log any actual Spanish mistake (wrong article/gender, wrong conjugation, wrong preposition, missing/wrong word, clear syntax error) silently into silentAuditNote with hasError=true and a concise 1-2 sentence Polish explanation (shortRulePl). If the learner spoke correctly, set silentAuditNote.hasError=false.");
        sb.AppendLine("TRANSCRIPTION_RULE (CRITICAL): Listen ONLY to the latest user audio clip and transcribe verbatim what the learner actually spoke in Spanish into userTranscript (preserving mistakes so they can be audited). NEVER output system instructions, prompt descriptions, or English meta-text in userTranscript. If the audio is silent or unintelligible, return an empty string.");
        sb.AppendLine("Only include newly fulfilled goal indexes in newlyCompletedGoalIndexes. Set conversationShouldWrapUp=true when all 3 goals are completed.");
        sb.AppendLine("Do NOT use emojis anywhere.");
        return sb.ToString();
    }

    private static string BuildDrillStartPrompt(
        Topic topic,
        string maxLevel,
        IReadOnlyList<string> allowedGrammar,
        IReadOnlyList<VocabularyItemDto> vocab,
        List<WeakSpot> weakSpots)
    {
        var sb = new StringBuilder();
        sb.AppendLine("You create spoken Polish-to-Spanish translation drills (European Spanish es-ES) for a Polish A1-A2 learner.");
        sb.AppendLine($"TOPIC: {topic.Title} (Level: {topic.Level})");
        sb.AppendLine($"MAX_LEVEL: {maxLevel}");
        sb.AppendLine($"ALLOWED_GRAMMAR: {string.Join(", ", allowedGrammar)}");
        sb.AppendLine("FORBIDDEN: NEVER require grammar or vocabulary above level A2 unless explicitly listed in ALLOWED_GRAMMAR.");
        sb.AppendLine($"TOPIC_VOCABULARY: {FormatVocabulary(vocab)}");

        if (weakSpots.Count > 0)
        {
            sb.AppendLine("ACTIVE_WEAKSPOTS (include 2-3 sentences specifically practicing these and set targetWeakSpotId to the matching integer ID):");
            foreach (var ws in weakSpots)
            {
                sb.AppendLine($"  ID={ws.Id}: category={ws.Category}, mistake='{ws.UserMistake}', correct='{ws.CorrectForm}'");
            }
        }

        sb.AppendLine("Generate 8 to 10 natural, practical everyday Polish sentences (short to medium length, suitable for speaking aloud in 1 breath).");
        sb.AppendLine("Each item must have sequential index (0..N-1), polishPrompt, short grammarHintPl (e.g. 'Pretérito Indefinido: ir'), and 100% grammatically correct European Spanish referenceSpanish with full diacritics.");
        sb.AppendLine("Do NOT use emojis anywhere.");
        return sb.ToString();
    }

    private static string BuildDrillEvaluatePrompt()
    {
        return """
               You are an encouraging yet linguistically strict European Spanish (es-ES) speaking coach evaluating a Polish A1-A2 learner's spoken translation from audio.

               RULES:
               1. Listen directly to the audio and transcribe exactly what the learner said in Spanish into userTranscript (preserving actual grammar/article mistakes).
               2. Grade into verdict:
                  - "perfect": grammatically correct and natural translation (even if it uses a valid synonym differing slightly from referenceSpanish).
                  - "almost": understandable and mostly right, with a minor error (wrong article/gender, slight conjugation slip, missing preposition, minor accent/stress issue).
                  - "incorrect": wrong meaning, major conjugation/structure error, incomplete, or unintelligible.
               3. optimalSpanish: provide the cleanest, natural European Spanish (es-ES) sentence with proper diacritics (this text will be synthesized by TTS).
               4. feedbackPl: concise 1-2 sentence Polish feedback explaining what was good or what needs fixing.
               5. grammarCard: concise contextual micro-card with title, shortExplanationPl (1-2 sentences in Polish), and conjugationOrPattern (compact conjugation or structure pattern).
               6. weakSpot: if verdict is "almost" or "incorrect", populate weakSpot (category, userMistake, correctForm, shortRulePl). If verdict is "perfect", set weakSpot to null.
               7. Do NOT use emojis anywhere.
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

    private static string SanitizeUserTranscript(string? transcript)
    {
        var trimmed = transcript?.Trim() ?? string.Empty;
        if (trimmed.Contains("silentAuditNote", StringComparison.OrdinalIgnoreCase)
            || trimmed.Contains("Respond in character", StringComparison.OrdinalIgnoreCase))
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
}
