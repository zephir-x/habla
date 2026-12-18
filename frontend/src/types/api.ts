// Shared TypeScript contracts mirroring backend Habla.Api DTOs.

export type MascotState = 'idle' | 'listening' | 'thinking' | 'speaking' | 'happy' | 'waiting';

export type AppTab = 'home' | 'studio' | 'guide' | 'topics' | 'weakspots';
export type StudioMode = 'roleplay' | 'drill';
export type UiLang = 'pl' | 'en';

export interface AuthMeResponse {
  isOwner: boolean;
  sandboxRemainingTurns: number;
  sandboxMaxTurns: number;
  sandboxAvailable: boolean;
}

export interface AuthActionResponse {
  isOwner: boolean;
}

interface VocabularyItemDto {
  es: string;
  pl: string;
}

export interface TopicDto {
  id: number;
  sourceName: string;
  level: string;
  title: string;
  grammarFocus: string[];
  vocabulary: VocabularyItemDto[];
  isDemoSeed: boolean;
  createdAt: string;
}

export interface PdfImportAcceptedResponse {
  jobId: string;
}

export interface PdfImportJobStatusDto {
  jobId: string;
  status: 'Queued' | 'Processing' | 'Completed' | 'Failed';
  phase: 'Queued' | 'Analyzing' | 'Processing' | 'Finalizing' | 'Completed' | 'Failed';
  processedChunks: number;
  totalChunks: number;
  importedTopicsCount: number;
  skippedTopicsCount: number;
  currentItem: string | null;
  statusMessage: string | null;
  error: string | null;
}

export interface DeleteTopicsBySourceResponse {
  sourceName: string;
  deletedCount: number;
}

export interface RoleplayStartRequest {
  topicId?: number | null;
  uiLang?: UiLang;
}

export interface RoleplayScenarioDto {
  scenarioTitlePl: string;
  settingPl: string;
  aiRole: string;
  goalsPl: string[];
  openingLineEs: string;
  openingLinePl?: string;
}

export interface RoleplayStartResponse {
  sessionId: string | null;
  topicId: number;
  topicTitle: string;
  scenario: RoleplayScenarioDto;
  audioBase64: string;
}

export interface RoleplayHistoryMessageDto {
  role: 'User' | 'Assistant';
  transcript: string;
}

export interface SandboxRoleplayStateDto {
  topicId: number;
  scenario: RoleplayScenarioDto;
  completedGoalIndexes: number[];
  history: RoleplayHistoryMessageDto[];
}

export interface SilentAuditNoteDto {
  hasError: boolean;
  category?: string | null;
  userMistake?: string | null;
  correctForm?: string | null;
  shortRulePl?: string | null;
}

export interface RoleplayTurnResponse {
  userTranscript: string;
  assistantReplyEs: string;
  assistantReplyPl?: string;
  audioBase64: string;
  newlyCompletedGoalIndexes: number[];
  conversationShouldWrapUp: boolean;
  silentAuditNote: SilentAuditNoteDto | null;
}

interface RoleplayGoalAuditDto {
  goalPl: string;
  completed: boolean;
}

export interface RoleplayFinishRequest {
  sessionId?: string | null;
  sandboxAuditNotes?: SilentAuditNoteDto[] | null;
  sandboxGoalsPl?: string[] | null;
  sandboxCompletedGoalIndexes?: number[] | null;
}

export interface RoleplaySummaryDto {
  sessionId: string | null;
  totalMistakes: number;
  auditNotes: SilentAuditNoteDto[];
  completedGoalsCount: number;
  totalGoalsCount: number;
  goals: RoleplayGoalAuditDto[];
}

export interface DrillStartRequest {
  topicId?: number | null;
  uiLang?: UiLang;
}

export interface DrillItemDto {
  index: number;
  polishPrompt: string;
  grammarHintPl: string;
  referenceSpanish: string;
  targetWeakSpotId?: number | null;
}

export interface DrillStartResponse {
  sessionId: string | null;
  topicId: number;
  topicTitle: string;
  items: DrillItemDto[];
}

export interface DrillFinishRequest {
  sessionId?: string | null;
}

export interface DrillSessionSummaryDto {
  sessionId: string | null;
  evaluatedCount: number;
  perfectCount: number;
  almostCount: number;
  incorrectCount: number;
  finishedAtUtc: string;
}

export interface GrammarCardDto {
  title: string;
  shortExplanationPl: string;
  conjugationOrPattern?: string | null;
}

interface WeakSpotNoteDto {
  category: string;
  userMistake: string;
  correctForm: string;
  shortRulePl: string;
}

export interface DrillEvaluateResponse {
  userTranscript: string;
  verdict: 'perfect' | 'almost' | 'incorrect' | 'no_speech';
  optimalSpanish: string;
  audioBase64: string;
  feedbackPl: string;
  grammarCard: GrammarCardDto;
  weakSpot: WeakSpotNoteDto | null;
}

export interface WeakSpotDto {
  id: number;
  category: string;
  userMistake: string;
  correctForm: string;
  shortRulePl: string;
  errorCount: number;
  correctStreak: number;
  mastered: boolean;
  lastSeenAt: string;
}

export interface TtsReplayRequest {
  text: string;
  slow: boolean;
}

export interface TtsReplayResponse {
  audioBase64: string;
  cached: boolean;
}

export interface LanguageCheckRequest {
  text: string;
  uiLang?: UiLang;
}

export interface LanguageCheckResponse {
  status: 'perfect' | 'corrected' | 'translated' | 'rejected';
  detectedDirection: 'es_to_ui' | 'ui_to_es' | 'invalid';
  correctedSpanish: string;
  translation: string;
  note: string;
  exampleEs: string | null;
  exampleTranslation: string | null;
  cached: boolean;
}
