// DTOs serialized/deserialized via System.Text.Json and ASP.NET Core Minimal APIs.
// ReSharper disable ClassNeverInstantiated.Global
// ReSharper disable NotAccessedPositionalProperty.Global

namespace Habla.Api.Models;

// DTOs for Voice Drill batch generation, spoken evaluation, and contextual grammar micro-cards.
public sealed record DrillStartRequest(int? TopicId = null, string? UiLang = null);

public sealed record DrillItemDto(
    int Index,
    string PolishPrompt,
    string GrammarHintPl,
    string ReferenceSpanish,
    int? TargetWeakSpotId = null);

public sealed record DrillBatchModelOutput(List<DrillItemDto> Items);

public sealed record DrillStartResponse(
    Guid? SessionId,
    int TopicId,
    string TopicTitle,
    List<DrillItemDto> Items);

public sealed record DrillFinishRequest(Guid? SessionId = null);

public sealed record DrillSessionSummaryDto(
    Guid? SessionId,
    int EvaluatedCount,
    int PerfectCount,
    int AlmostCount,
    int IncorrectCount,
    DateTime FinishedAtUtc);

public sealed record GrammarCardDto(
    string Title,
    string ShortExplanationPl,
    string? ConjugationOrPattern = null);

public sealed record WeakSpotNoteDto(
    string Category,
    string UserMistake,
    string CorrectForm,
    string ShortRulePl);

public sealed record DrillEvaluationModelOutput(
    string UserTranscript,
    string Verdict,
    string OptimalSpanish,
    string FeedbackPl,
    GrammarCardDto GrammarCard,
    WeakSpotNoteDto? WeakSpot);

public sealed record DrillEvaluateResponse(
    string UserTranscript,
    string Verdict,
    string OptimalSpanish,
    string AudioBase64,
    string FeedbackPl,
    GrammarCardDto GrammarCard,
    WeakSpotNoteDto? WeakSpot);
