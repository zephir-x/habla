import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Circle,
  Eye,
  EyeOff,
  Languages,
  Loader2,
  MessageSquare,
  RotateCcw,
} from 'lucide-react';
import { audioPlayback } from '../api/audioPlayback';
import { api, getFriendlyErrorMessage } from '../api/client';
import { soundEngine } from '../api/soundEngine';
import { AnimatedEllipsisText } from '../components/AnimatedEllipsisText';
import { AudioPlayer } from '../components/AudioPlayer';
import { CollapsibleSection } from '../components/CollapsibleSection';
import { SessionPaceSummary } from '../components/LuciaNudgeBubble';
import { MissionCard } from '../components/MissionCard';
import { ModeSetupView } from '../components/ModeSetupView';
import type { NotificationVariant } from '../components/NotificationDock';
import { StudioTooltip } from '../components/StudioTooltip';
import { VoiceRecorder } from '../components/VoiceRecorder';
import { useHasFinePointer } from '../hooks/useHasFinePointer';
import { useResponseNudge } from '../hooks/useResponseNudge';
import { useVoiceSessionAudio } from '../hooks/useVoiceSessionAudio';
import { useI18n } from '../i18n/I18nContext';
import type {
  MascotState,
  RoleplayHistoryMessageDto,
  RoleplayScenarioDto,
  RoleplaySummaryDto,
  SandboxRoleplayStateDto,
  SilentAuditNoteDto,
  TopicDto,
} from '../types/api';

interface RoleplayPageProps {
  topics: TopicDto[];
  isActive: boolean;
  isOwner: boolean;
  sandboxAvailable: boolean;
  isModalOpen: boolean;
  onRefreshAuth: () => Promise<void>;
  onNotify: (message: string, variant?: NotificationVariant) => void;
}

interface ChatMessageItem {
  id: string;
  role: 'User' | 'Assistant';
  transcript: string;
  translationPl?: string;
  audioBase64?: string;
  revealed?: boolean;
  showTranslation?: boolean;
}

interface StoredSandboxRoleplay {
  topicId: number;
  topicTitle: string;
  scenario: RoleplayScenarioDto;
  completedGoalIndexes: number[];
  messages: ChatMessageItem[];
  auditNotes: SilentAuditNoteDto[];
}

const SANDBOX_STORAGE_KEY = 'habla_sandbox_roleplay_v1';

function loadSandboxSession(): StoredSandboxRoleplay | null {
  try {
    const raw = sessionStorage.getItem(SANDBOX_STORAGE_KEY);
    if (!raw) {
      return null;
    }
    return JSON.parse(raw) as StoredSandboxRoleplay;
  } catch {
    return null;
  }
}

function saveSandboxSession(state: StoredSandboxRoleplay | null): void {
  try {
    if (!state) {
      sessionStorage.removeItem(SANDBOX_STORAGE_KEY);
      return;
    }
    // Omit bulky Base64 audio when persisting to sessionStorage to stay safely under browser quotas.
    const lightweight: StoredSandboxRoleplay = {
      ...state,
      messages: state.messages.map((msg) => ({
        id: msg.id,
        role: msg.role,
        transcript: msg.transcript,
        translationPl: msg.translationPl,
        revealed: msg.revealed,
        showTranslation: msg.showTranslation,
      })),
    };
    sessionStorage.setItem(SANDBOX_STORAGE_KEY, JSON.stringify(lightweight));
  } catch {
    // Ignore storage quota errors cleanly.
  }
}

// Open-canvas Roleplay studio with transparent page header, liquid-ink setup cards, pinned mission stage, and full-page chat flow.
export function RoleplayPage({
  topics,
  isActive,
  isOwner,
  sandboxAvailable,
  isModalOpen,
  onRefreshAuth,
  onNotify,
}: RoleplayPageProps) {
  const [selectedTopicId, setSelectedTopicId] = useState<string>('random');
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [activeTopicId, setActiveTopicId] = useState<number | null>(null);
  const [activeTopicTitle, setActiveTopicTitle] = useState<string>('');
  const [scenario, setScenario] = useState<RoleplayScenarioDto | null>(null);
  const [completedGoals, setCompletedGoals] = useState<number[]>([]);
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [auditNotes, setAuditNotes] = useState<SilentAuditNoteDto[]>([]);
  const [summary, setSummary] = useState<RoleplaySummaryDto | null>(null);

  const [starting, setStarting] = useState(false);
  const [sendingTurn, setSendingTurn] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [celebrating, setCelebrating] = useState(false);
  const [nudgeCount, setNudgeCount] = useState(0);

  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const wrapUpNotifiedRef = useRef(false);
  const hasFinePointer = useHasFinePointer();
  const { lang, t } = useI18n();

  const handleAutoplayBlocked = useCallback(() => {
    onNotify(t.conversation.autoplayBlocked, 'warning');
  }, [onNotify, t.conversation.autoplayBlocked]);

  const { isSpeaking, setIsSpeaking, audioLevel, setAudioLevel, playAutoReply } = useVoiceSessionAudio({
    isActive,
    isRecording,
    onAutoplayBlocked: handleAutoplayBlocked,
  });

  const selectedTopic = useMemo(() => {
    if (selectedTopicId === 'random') {
      return null;
    }
    return topics.find((t) => String(t.id) === selectedTopicId) ?? null;
  }, [selectedTopicId, topics]);

  // Restore active Sandbox session from sessionStorage on initial mount when not Owner.
  useEffect(() => {
    if (isOwner || scenario) {
      return;
    }
    const restored = loadSandboxSession();
    if (restored) {
      setActiveTopicId(restored.topicId);
      setActiveTopicTitle(restored.topicTitle);
      setScenario(restored.scenario);
      setCompletedGoals(restored.completedGoalIndexes);
      setMessages(restored.messages);
      setAuditNotes(restored.auditNotes);
    }
  }, [isOwner, scenario]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, summary]);

  const canRecordTurn =
    Boolean(scenario) &&
    !summary &&
    isActive &&
    !isModalOpen &&
    !starting &&
    !sendingTurn &&
    !finishing &&
    !isRecording &&
    !isSpeaking &&
    (isOwner || sandboxAvailable);

  const nudge = useResponseNudge({
    armed: canRecordTurn,
    resetKey: `${scenario?.scenarioTitlePl ?? ''}-${messages.length}`,
    quotes: t.nudge.quotes,
    onNudge: () => {
      setNudgeCount((prev) => prev + 1);
      void soundEngine.playSfx('nudge');
    },
  });

  const mascotState: MascotState = isRecording
    ? 'listening'
    : starting || sendingTurn || finishing
      ? 'thinking'
      : isSpeaking
        ? 'speaking'
        : celebrating
          ? 'happy'
          : nudge.isWaiting
            ? 'waiting'
            : 'idle';

  const handleStart = async () => {
    if (starting) {
      return;
    }
    if (!isOwner && !sandboxAvailable) {
      onNotify(t.conversation.demoLimitNotice, 'warning');
      return;
    }

    audioPlayback.unlock();
    setStarting(true);
    setSummary(null);
    setCelebrating(false);
    setNudgeCount(0);
    wrapUpNotifiedRef.current = false;

    try {
      const topicId = selectedTopicId === 'random' ? null : Number(selectedTopicId);
      const response = await api.startRoleplay({ topicId, uiLang: isOwner ? 'pl' : lang });
      const openingMessage: ChatMessageItem = {
        id: crypto.randomUUID(),
        role: 'Assistant',
        transcript: response.scenario.openingLineEs,
        translationPl: response.scenario.openingLinePl || undefined,
        audioBase64: response.audioBase64,
        revealed: false,
        showTranslation: false,
      };

      setSessionId(response.sessionId);
      setActiveTopicId(response.topicId);
      setActiveTopicTitle(response.topicTitle);
      setScenario(response.scenario);
      setCompletedGoals([]);
      setMessages([openingMessage]);
      setAuditNotes([]);

      if (!isOwner) {
        saveSandboxSession({
          topicId: response.topicId,
          topicTitle: response.topicTitle,
          scenario: response.scenario,
          completedGoalIndexes: [],
          messages: [openingMessage],
          auditNotes: [],
        });
      }

      playAutoReply(response.audioBase64);
      void onRefreshAuth();
    } catch (err) {
      onNotify(getFriendlyErrorMessage(err, lang), 'error');
    } finally {
      setStarting(false);
    }
  };

  const handleAudioReady = async (blob: Blob, mimeType: string) => {
    if (!scenario || activeTopicId === null) {
      return;
    }

    setSendingTurn(true);

    try {
      const formData = new FormData();
      const extension = mimeType.includes('mp4') ? 'm4a' : mimeType.includes('ogg') ? 'ogg' : 'webm';
      formData.append('audio', blob, `turn.${extension}`);
      formData.append('mimeType', mimeType);
      formData.append('uiLang', isOwner ? 'pl' : lang);

      if (isOwner && sessionId) {
        formData.append('sessionId', sessionId);
      } else {
        const recentHistory: RoleplayHistoryMessageDto[] = messages
          .slice(-8)
          .map((m) => ({ role: m.role, transcript: m.transcript }));
        const sandboxState: SandboxRoleplayStateDto = {
          topicId: activeTopicId,
          scenario,
          completedGoalIndexes: completedGoals,
          history: recentHistory,
        };
        formData.append('sandboxState', JSON.stringify(sandboxState));
      }

      const response = await api.sendRoleplayTurn(formData);

      // If no speech was detected, ask the learner to repeat cleanly without adding empty bubbles or mistakes.
      if (!response.userTranscript.trim()) {
        onNotify(t.conversation.noSpeechNotice, 'warning');
        void onRefreshAuth();
        return;
      }

      const userBubble: ChatMessageItem = {
        id: crypto.randomUUID(),
        role: 'User',
        transcript: response.userTranscript,
      };
      const assistantBubble: ChatMessageItem = {
        id: crypto.randomUUID(),
        role: 'Assistant',
        transcript: response.assistantReplyEs,
        translationPl: response.assistantReplyPl || undefined,
        audioBase64: response.audioBase64,
        revealed: false,
        showTranslation: false,
      };

      const nextMessages = [...messages, userBubble, assistantBubble];
      const nextGoals = Array.from(new Set([...completedGoals, ...response.newlyCompletedGoalIndexes])).sort();
      const nextAuditNotes =
        response.silentAuditNote && response.silentAuditNote.hasError
          ? [...auditNotes, response.silentAuditNote]
          : auditNotes;

      setMessages(nextMessages);
      setCompletedGoals(nextGoals);
      setAuditNotes(nextAuditNotes);

      const goalsDone = response.conversationShouldWrapUp || nextGoals.length >= scenario.goalsPl.length;
      if (goalsDone && !wrapUpNotifiedRef.current) {
        wrapUpNotifiedRef.current = true;
        onNotify(t.conversation.goalsWrapUpNotice, 'success');
      }

      if (response.newlyCompletedGoalIndexes.length > 0) {
        setCelebrating(true);
        void soundEngine.playSfx('goal');
        window.setTimeout(() => setCelebrating(false), 2600);
      }

      if (!isOwner) {
        saveSandboxSession({
          topicId: activeTopicId,
          topicTitle: activeTopicTitle,
          scenario,
          completedGoalIndexes: nextGoals,
          messages: nextMessages,
          auditNotes: nextAuditNotes,
        });
      }

      playAutoReply(response.audioBase64);
      void onRefreshAuth();
    } catch (err) {
      onNotify(getFriendlyErrorMessage(err, lang), 'error');
    } finally {
      setSendingTurn(false);
    }
  };

  const handleFinish = async () => {
    if (finishing || !scenario) {
      return;
    }

    audioPlayback.stop();
    setFinishing(true);

    try {
      const result = await api.finishRoleplay({
        sessionId: isOwner ? sessionId : null,
        sandboxAuditNotes: isOwner ? null : auditNotes,
        sandboxGoalsPl: isOwner ? null : scenario.goalsPl,
        sandboxCompletedGoalIndexes: isOwner ? null : completedGoals,
      });
      setSummary(result);
      if (!isOwner) {
        saveSandboxSession(null);
      }
      const allGoalsCompleted =
        result.totalGoalsCount > 0 && result.completedGoalsCount >= result.totalGoalsCount;
      if (allGoalsCompleted && result.totalMistakes === 0) {
        setCelebrating(true);
      }
      void soundEngine.playSfx(
        allGoalsCompleted && result.totalMistakes <= 1 ? 'finish-happy' : 'finish-neutral',
      );
    } catch (err) {
      onNotify(getFriendlyErrorMessage(err, lang), 'error');
    } finally {
      setFinishing(false);
    }
  };

  const handleReset = () => {
    audioPlayback.stop();
    setSessionId(null);
    setActiveTopicId(null);
    setActiveTopicTitle('');
    setScenario(null);
    setCompletedGoals([]);
    setMessages([]);
    setAuditNotes([]);
    setSummary(null);
    setCelebrating(false);
    setNudgeCount(0);
    wrapUpNotifiedRef.current = false;
    saveSandboxSession(null);
  };

  const toggleRevealMessage = (messageId: string) => {
    setMessages((prev) => prev.map((m) => (m.id === messageId ? { ...m, revealed: !m.revealed } : m)));
  };

  const toggleTranslationMessage = (messageId: string) => {
    setMessages((prev) =>
      prev.map((m) => (m.id === messageId ? { ...m, showTranslation: !m.showTranslation } : m)),
    );
  };

  const attachAudioToMessage = (messageId: string, audioBase64: string) => {
    setMessages((prev) => prev.map((m) => (m.id === messageId ? { ...m, audioBase64 } : m)));
  };

  if (!scenario) {
    return (
      <ModeSetupView
        viewKey="roleplay-setup"
        selectId="roleplay-topic-select"
        eyebrow={t.conversation.eyebrow}
        title={t.conversation.title}
        badgeLabel={t.conversation.badgeLabel}
        badgeValue={topics.length}
        intro={t.conversation.intro}
        topicLabel={t.conversation.topicLabel}
        emptyScopeHint={t.conversation.emptyScopeHint}
        levelLabel={t.conversation.levelLabel}
        randomModeLabel={t.conversation.randomModeLabel}
        startButton={t.conversation.startButton}
        startingButton={t.conversation.startingButton}
        startIcon={<MessageSquare className="h-4 w-4" />}
        luciaHint={
          starting
            ? t.conversation.luciaStarting
            : hasFinePointer
              ? t.conversation.luciaDesktopHint
              : t.conversation.luciaTouchHint
        }
        steps={t.conversation.steps}
        topics={topics}
        selectedTopicId={selectedTopicId}
        selectedTopic={selectedTopic}
        starting={starting}
        startDisabled={starting || (!isOwner && !sandboxAvailable)}
        onSelectTopic={setSelectedTopicId}
        onStart={() => void handleStart()}
      />
    );
  }

  return (
    <div key="roleplay-active" className="studio-blur-reveal space-y-5">
      {/* Standalone pinned Roleplay mission stage */}
      <MissionCard
        scenario={scenario}
        topicTitle={activeTopicTitle}
        completedGoalIndexes={completedGoals}
        mascotState={mascotState}
        audioLevel={audioLevel}
        nudgeMessage={nudge.nudgeMessage}
        hasSummary={Boolean(summary)}
        finishing={finishing}
        sendingTurn={sendingTurn}
        onReset={handleReset}
        onFinish={() => void handleFinish()}
      />

      {/* Open-canvas conversation feed & post-session audit report with clear non-overlapping spacing */}
      <section className="min-h-[38vh] space-y-4 pt-1 pb-6">
        {messages.map((message) => {
          if (message.role === 'User') {
            return (
              <div key={message.id} className="studio-enter flex justify-end">
                <div className="max-w-[85%] rounded-2xl rounded-tr-sm bg-ink px-4 py-3 text-sm text-white shadow-sm sm:max-w-[75%]">
                  <div className="mb-1 font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-400">
                    {t.conversation.userBubbleLabel}
                  </div>
                  <p className="leading-relaxed">{message.transcript}</p>
                </div>
              </div>
            );
          }

          return (
            <div key={message.id} className="studio-enter flex justify-start">
              <div className="studio-interactive-row max-w-[92%] space-y-2.5 rounded-2xl rounded-tl-sm border border-hairline bg-white px-4 py-3.5 shadow-xs sm:max-w-[80%]">
                <div className="flex items-center gap-2">
                  <span className="h-1.5 w-1.5 rounded-full vice-gradient-bg" />
                  <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-subtle">
                    LUCIA
                  </span>
                </div>

                <p
                  className={`text-sm leading-relaxed text-ink transition-all duration-200 ${
                    message.revealed ? '' : 'select-none blur-[6px]'
                  }`}
                >
                  {message.transcript}
                </p>

                {message.translationPl && (
                  <CollapsibleSection isOpen={Boolean(message.showTranslation)}>
                    <p className="pt-1 text-xs font-medium italic leading-relaxed vice-gradient-text">
                      {message.translationPl}
                    </p>
                  </CollapsibleSection>
                )}

                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <AudioPlayer
                    audioBase64={message.audioBase64}
                    spanishText={message.transcript}
                    isOwner={isOwner}
                    onAudioLoaded={(loadedBase64) => attachAudioToMessage(message.id, loadedBase64)}
                    onSpeakingChange={setIsSpeaking}
                    onAudioLevelChange={setAudioLevel}
                    onError={(msg) => onNotify(msg, 'error')}
                  />

                  <StudioTooltip content={t.tooltips.revealTextBody}>
                    <button
                      type="button"
                      onClick={() => {
                        toggleRevealMessage(message.id);
                        nudge.resetTimer();
                      }}
                      aria-pressed={Boolean(message.revealed)}
                      className="studio-btn-secondary inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] sm:px-3 sm:text-xs"
                    >
                      {message.revealed ? (
                        <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      <span>{message.revealed ? t.conversation.hideText : t.conversation.revealText}</span>
                    </button>
                  </StudioTooltip>

                  {message.translationPl && (
                    <StudioTooltip content={t.tooltips.translateBody}>
                      <button
                        type="button"
                        onClick={() => {
                          toggleTranslationMessage(message.id);
                          nudge.resetTimer();
                        }}
                        aria-pressed={Boolean(message.showTranslation)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] sm:px-3 sm:text-xs ${
                          message.showTranslation ? 'studio-btn-primary' : 'studio-btn-secondary'
                        }`}
                      >
                        <Languages className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{message.showTranslation ? t.conversation.hideTranslation : t.conversation.translate}</span>
                      </button>
                    </StudioTooltip>
                  )}
                </div>
              </div>
            </div>
          );
        })}

        {sendingTurn && (
          <div className="studio-enter flex justify-start" role="status" aria-live="polite">
            <div className="inline-flex items-center gap-2 rounded-2xl border border-hairline bg-white px-4 py-3 text-xs font-medium text-ink-muted shadow-sm">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-vice-pink" aria-hidden="true" />
              <span>
                <AnimatedEllipsisText text={t.conversation.processingTurn} />
              </span>
            </div>
          </div>
        )}

        {summary && (
          <div className="studio-frame studio-enter vice-hairline-top mt-6 space-y-5 overflow-hidden p-4 sm:p-6">
            <div className="flex flex-col items-center justify-between gap-3 text-center sm:flex-row sm:text-left">
              <div>
                <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-subtle">
                  {t.conversation.reportEyebrow(summary.completedGoalsCount, summary.totalGoalsCount)}
                </div>
                <h3 className="mt-0.5 font-display text-base font-bold text-ink sm:text-lg">
                  {summary.totalGoalsCount > 0 && summary.completedGoalsCount < summary.totalGoalsCount ? (
                    t.conversation.reportIncompleteTitle(summary.completedGoalsCount, summary.totalGoalsCount)
                  ) : summary.totalMistakes === 0 ? (
                    <span className="vice-gradient-text">{t.conversation.reportFlawlessTitle}</span>
                  ) : (
                    t.conversation.reportCompletedWithNotes(summary.totalMistakes)
                  )}
                </h3>
              </div>

              <button
                type="button"
                onClick={handleReset}
                className="studio-btn-primary inline-flex w-full items-center justify-center gap-2 px-4 py-2 text-xs sm:w-auto"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>{t.conversation.newScenario}</span>
              </button>
            </div>

            {/* Speaking-pace summary based on 15s waiting nudges */}
            <SessionPaceSummary nudgeCount={nudgeCount} timerEnabled={nudge.enabled} />

            {/* Goal completion audit */}
            {summary.goals.length > 0 && (
              <div className="space-y-2.5">
                {summary.completedGoalsCount < summary.totalGoalsCount && (
                  <div className="flex items-start gap-2.5 rounded-xl border border-vice-orange/35 bg-vice-orange/[0.07] px-3.5 py-2.5 text-xs text-vice-orange-ink">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-vice-orange" />
                    <span>
                      {t.conversation.missedGoalsWarning(summary.totalGoalsCount - summary.completedGoalsCount)}
                    </span>
                  </div>
                )}

                <ul className="grid gap-2 sm:grid-cols-3">
                  {summary.goals.map((goal, idx) => (
                    <li
                      key={idx}
                      className={`flex items-start gap-2 rounded-xl border px-3 py-2.5 text-xs leading-snug ${
                        goal.completed
                          ? 'border-vice-violet/35 bg-vice-violet/6 text-ink'
                          : 'border-vice-orange/30 bg-canvas text-ink-muted'
                      }`}
                    >
                      {goal.completed ? (
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-vice-violet" />
                      ) : (
                        <Circle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-vice-orange" />
                      )}
                      <div>
                        <div className="font-mono text-[9px] font-semibold uppercase tracking-wider text-ink-subtle">
                          {goal.completed ? t.conversation.goalDone : t.conversation.goalMissed}
                        </div>
                        <div className="mt-0.5">{goal.goalPl}</div>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {summary.auditNotes.length > 0 ? (
              <>
                {/* Mobile stacked audit cards (zero horizontal table scrolling) */}
                <div className="space-y-2.5 sm:hidden">
                  {summary.auditNotes.map((note, idx) => (
                    <div
                      key={idx}
                      className="space-y-1.5 rounded-xl border border-hairline bg-canvas/70 p-3.5 text-xs"
                    >
                      <span className="inline-block rounded border border-hairline bg-white px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-ink-subtle">
                        {t.categories[note.category ?? ''] ?? note.category ?? t.conversation.generalCategory}
                      </span>
                      <div className="flex flex-wrap items-baseline gap-1.5 text-[13px]">
                        <span className="text-vice-pink-deep line-through decoration-vice-pink/50">
                          {note.userMistake || '-'}
                        </span>
                        <span className="font-mono text-[11px] text-ink-icon">-&gt;</span>
                        <span className="font-semibold text-vice-violet-deep">{note.correctForm || '-'}</span>
                      </div>
                      <p className="leading-relaxed text-ink-muted">{note.shortRulePl || '-'}</p>
                    </div>
                  ))}
                </div>

                {/* Desktop editorial 4-column table */}
                <div className="hidden overflow-x-auto rounded-xl border border-hairline sm:block">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-hairline bg-canvas font-mono text-[10px] uppercase tracking-wider text-ink-subtle">
                      <tr>
                        <th className="px-3.5 py-2.5">{t.conversation.tableCategory}</th>
                        <th className="px-3.5 py-2.5">{t.conversation.tableYouSaid}</th>
                        <th className="px-3.5 py-2.5">{t.conversation.tableBetter}</th>
                        <th className="px-3.5 py-2.5">{t.conversation.tableRule}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-hairline bg-white">
                      {summary.auditNotes.map((note, idx) => (
                        <tr key={idx}>
                          <td className="whitespace-nowrap px-3.5 py-3 font-mono text-[11px] text-ink-subtle">
                            {t.categories[note.category ?? ''] ?? note.category ?? t.conversation.generalCategory}
                          </td>
                          <td className="px-3.5 py-3 text-vice-pink-deep line-through decoration-vice-pink/50">
                            {note.userMistake || '-'}
                          </td>
                          <td className="px-3.5 py-3 font-medium text-vice-violet-deep">{note.correctForm || '-'}</td>
                          <td className="px-3.5 py-3 text-ink-muted">{note.shortRulePl || '-'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            ) : summary.completedGoalsCount >= summary.totalGoalsCount ? (
              <div className="flex items-center gap-2 rounded-xl border border-vice-violet/30 bg-vice-violet/6 px-4 py-3 text-sm text-ink">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-vice-violet" />
                <span>{t.conversation.noMistakesComplete}</span>
              </div>
            ) : (
              <div className="rounded-xl border border-hairline bg-canvas px-4 py-3 text-xs text-ink-muted">
                {t.conversation.noMistakesSoFar}
              </div>
            )}
          </div>
        )}

        <div ref={chatEndRef} />
      </section>

      {/* Sticky floating Voice Console dock (only while conversation is active) */}
      {!summary && (
        <footer className="studio-frame sticky bottom-3 z-20 px-3.5 py-3 sm:bottom-4 sm:px-6 sm:py-3.5">
          <VoiceRecorder
            disabled={sendingTurn || finishing || (!isOwner && !sandboxAvailable)}
            isActive={isActive}
            isModalOpen={isModalOpen}
            nudge={nudge}
            onRecordingChange={setIsRecording}
            onAudioLevelChange={setAudioLevel}
            onAudioReady={(blob, mimeType) => void handleAudioReady(blob, mimeType)}
            onNotice={(msg) => onNotify(msg, 'warning')}
            onError={(msg) => onNotify(msg, 'error')}
          />
        </footer>
      )}
    </div>
  );
}
