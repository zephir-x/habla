// DTOs serialized/deserialized via System.Text.Json and ASP.NET Core Minimal APIs.
// ReSharper disable ClassNeverInstantiated.Global
// ReSharper disable NotAccessedPositionalProperty.Global

namespace Habla.Api.Models;

// DTOs for Roleplay scenario initialization, voice turns, silent auditing, translations, and goal-aware session summaries.
public sealed record RoleplayStartRequest(int? TopicId = null, string? UiLang = null);

public sealed record RoleplayScenarioDto(
    string ScenarioTitlePl,
    string SettingPl,
    string AiRole,
    List<string> GoalsPl,
    string OpeningLineEs,
    string OpeningLinePl = "");

public sealed record RoleplayStartResponse(
    Guid? SessionId,
    int TopicId,
    string TopicTitle,
    RoleplayScenarioDto Scenario,
    string AudioBase64);

public sealed record RoleplayHistoryMessageDto(
    string Role,
    string Transcript);

public sealed record SandboxRoleplayStateDto(
    int TopicId,
    RoleplayScenarioDto Scenario,
    List<int>? CompletedGoalIndexes = null,
    List<RoleplayHistoryMessageDto>? History = null);

public sealed record SilentAuditNoteDto(
    bool HasError,
    string? Category = null,
    string? UserMistake = null,
    string? CorrectForm = null,
    string? ShortRulePl = null);

public sealed record RoleplayTurnModelOutput(
    string UserTranscript,
    string AssistantReplyEs,
    string AssistantReplyPl,
    List<int> NewlyCompletedGoalIndexes,
    bool ConversationShouldWrapUp,
    SilentAuditNoteDto? SilentAuditNote);

public sealed record RoleplayTurnResponse(
    string UserTranscript,
    string AssistantReplyEs,
    string AssistantReplyPl,
    string AudioBase64,
    List<int> NewlyCompletedGoalIndexes,
    bool ConversationShouldWrapUp,
    SilentAuditNoteDto? SilentAuditNote);

public sealed record RoleplayGoalAuditDto(
    string GoalPl,
    bool Completed);

public sealed record RoleplayFinishRequest(
    Guid? SessionId = null,
    List<SilentAuditNoteDto>? SandboxAuditNotes = null,
    List<string>? SandboxGoalsPl = null,
    List<int>? SandboxCompletedGoalIndexes = null);

public sealed record RoleplaySummaryDto(
    Guid? SessionId,
    int TotalMistakes,
    List<SilentAuditNoteDto> AuditNotes,
    int CompletedGoalsCount,
    int TotalGoalsCount,
    List<RoleplayGoalAuditDto> Goals);
