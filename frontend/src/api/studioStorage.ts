import type {
  DrillEvaluateResponse,
  DrillItemDto,
  RoleplayScenarioDto,
  SilentAuditNoteDto,
} from '../types/api';

export interface RoleplayChatMessage {
  id: string;
  role: 'User' | 'Assistant';
  transcript: string;
  translationPl?: string;
  audioBase64?: string;
  revealed?: boolean;
  showTranslation?: boolean;
}

export interface RoleplaySessionSeed {
  sessionId: string | null;
  topicId: number;
  topicTitle: string;
  scenario: RoleplayScenarioDto;
  completedGoalIndexes: number[];
  messages: RoleplayChatMessage[];
  auditNotes: SilentAuditNoteDto[];
  autoPlayOpening?: boolean;
}

export interface DrillScoreTracker {
  perfect: number;
  almost: number;
  incorrect: number;
}

export interface DrillSessionSeed {
  isOwner: boolean;
  sessionId: string | null;
  topicTitle: string;
  items: DrillItemDto[];
  currentIndex: number;
  evaluation: DrillEvaluateResponse | null;
  score: DrillScoreTracker;
  completed: boolean;
}

const SANDBOX_ROLEPLAY_KEY = 'habla_sandbox_roleplay_v1';
const DRILL_SESSION_KEY = 'habla_drill_session_v1';

// Lightweight sessionStorage persistence helpers (Base64 audio is stripped to stay safely under browser quotas).
export function loadStoredSandboxRoleplay(): RoleplaySessionSeed | null {
  try {
    const raw = sessionStorage.getItem(SANDBOX_ROLEPLAY_KEY);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as Omit<RoleplaySessionSeed, 'sessionId' | 'autoPlayOpening'>;
    return { ...parsed, sessionId: null, autoPlayOpening: false };
  } catch {
    return null;
  }
}

export function saveStoredSandboxRoleplay(
  state: Omit<RoleplaySessionSeed, 'sessionId' | 'autoPlayOpening'> | null,
): void {
  try {
    if (!state) {
      sessionStorage.removeItem(SANDBOX_ROLEPLAY_KEY);
      return;
    }
    const lightweight = {
      ...state,
      messages: state.messages.map(({ id, role, transcript, translationPl, revealed, showTranslation }) => ({
        id,
        role,
        transcript,
        translationPl,
        revealed,
        showTranslation,
      })),
    };
    sessionStorage.setItem(SANDBOX_ROLEPLAY_KEY, JSON.stringify(lightweight));
  } catch {
    // Ignore storage quota errors cleanly.
  }
}

export function loadStoredDrillSession(expectedOwner: boolean): DrillSessionSeed | null {
  try {
    const raw = sessionStorage.getItem(DRILL_SESSION_KEY);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as DrillSessionSeed;
    return parsed.isOwner === expectedOwner && parsed.items.length > 0 ? parsed : null;
  } catch {
    return null;
  }
}

export function saveStoredDrillSession(state: DrillSessionSeed | null): void {
  try {
    if (!state) {
      sessionStorage.removeItem(DRILL_SESSION_KEY);
      return;
    }
    const lightweight: DrillSessionSeed = {
      ...state,
      evaluation: state.evaluation ? { ...state.evaluation, audioBase64: '' } : null,
    };
    sessionStorage.setItem(DRILL_SESSION_KEY, JSON.stringify(lightweight));
  } catch {
    // Ignore storage quota errors cleanly.
  }
}
