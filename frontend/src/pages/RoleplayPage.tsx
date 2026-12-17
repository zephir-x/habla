import { useEffect, useMemo, useRef, useState } from 'react';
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
  Shuffle,
} from 'lucide-react';
import { audioPlayback } from '../api/audioPlayback';
import { api, getFriendlyErrorMessage } from '../api/client';
import { soundEngine } from '../api/soundEngine';
import { AnimatedEllipsisText } from '../components/AnimatedEllipsisText';
import { AudioPlayer } from '../components/AudioPlayer';
import { CollapsibleSection } from '../components/CollapsibleSection';
import { LiquidInkBackdrop } from '../components/LiquidInkBackdrop';
import { SessionPaceSummary } from '../components/LuciaNudgeBubble';
import { MascotAvatar } from '../components/MascotAvatar';
import { MissionCard } from '../components/MissionCard';
import type { NotificationVariant } from '../components/NotificationDock';
import { StudioMetaBadge } from '../components/StudioMetaBadge';
import { TopicScopePreview } from '../components/TopicScopePreview';
import { TopicSelect } from '../components/TopicSelect';
import { VoiceRecorder } from '../components/VoiceRecorder';
import { useHasFinePointer } from '../hooks/useHasFinePointer';
import { useResponseNudge } from '../hooks/useResponseNudge';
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
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [celebrating, setCelebrating] = useState(false);
  const [audioLevel, setAudioLevel] = useState(0);
  const [nudgeCount, setNudgeCount] = useState(0);

  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const wrapUpNotifiedRef = useRef(false);
  const hasFinePointer = useHasFinePointer();
  const { lang, t } = useI18n();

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

  useEffect(() => {
    if (!isActive) {
      audioPlayback.stop();
      setIsSpeaking(false);
      setAudioLevel(0);
      soundEngine.setVoiceActivity('idle');
    }
  }, [isActive]);

  useEffect(() => {
    if (!isActive) {
      return;
    }
    soundEngine.setVoiceActivity(isRecording ? 'recording' : isSpeaking ? 'speaking' : 'idle');
  }, [isActive, isRecording, isSpeaking]);

  useEffect(() => {
    return () => {
      audioPlayback.stop();
      soundEngine.setVoiceActivity('idle');
    };
  }, []);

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
      soundEngine.playSfx('nudge');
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

  const triggerAutoPlay = (base64: string) => {
    void audioPlayback.playBase64Mp3(base64, {
      playbackRate: 1.0,
      onStart: () => setIsSpeaking(true),
      onLevel: (level) => setAudioLevel(level),
      onEnd: () => {
        setIsSpeaking(false);
        setAudioLevel(0);
      },
      onAutoplayBlocked: () => {
        setIsSpeaking(false);
        onNotify(t.conversation.autoplayBlocked, 'warning');
      },
    });
  };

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

      triggerAutoPlay(response.audioBase64);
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

      triggerAutoPlay(response.audioBase64);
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
      <div key="roleplay-setup" className="studio-blur-reveal space-y-5 sm:space-y-6">
        {/* Open editorial header directly over static background pattern (centered on mobile) */}
        <header className="flex flex-col items-center space-y-2 text-center md:items-start md:text-left">
          <div className="flex w-full flex-wrap items-center justify-center gap-2 md:justify-between">
            <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[#6B7280] sm:text-[11px]">
              {t.conversation.eyebrow}
            </span>
            <StudioMetaBadge label={t.conversation.badgeLabel} value={topics.length} />
          </div>
          <h1 className="font-display text-xl font-bold tracking-tight text-[#09090B] sm:text-3xl">
            {t.conversation.title}
          </h1>
          <div className="h-[2px] w-16 rounded-full vice-gradient-flow" aria-hidden="true" />
        </header>

        {/* Top equal-height hero cards floating over open canvas with grainy Vice aurora mist */}
        <div className="grid gap-4 sm:gap-5 lg:grid-cols-12 lg:items-stretch">
          {/* Left control deck (no overflow-hidden on card itself so TopicSelect dropdown renders freely) */}
          <div className="studio-frame relative flex min-w-0 flex-col justify-between gap-4 p-4 sm:p-6 lg:col-span-7">
            <LiquidInkBackdrop topAccent />

            <div className="relative z-10 space-y-3.5 sm:space-y-4">
              <p className="text-center text-[13px] leading-relaxed text-[#52525B] md:text-left sm:text-sm">
                {t.conversation.intro}
              </p>

              <div className="space-y-2">
                <label
                  htmlFor="roleplay-topic-select"
                  className="block text-center font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[#6B7280] md:text-left"
                >
                  {t.conversation.topicLabel}
                </label>

                <TopicSelect
                  id="roleplay-topic-select"
                  topics={topics}
                  value={selectedTopicId}
                  onChange={setSelectedTopicId}
                  disabled={starting}
                />
              </div>

              <TopicScopePreview topic={selectedTopic} emptyHint={t.conversation.emptyScopeHint} />
            </div>

            <div className="relative z-10 flex flex-col items-center gap-3 border-t border-[#E4E4E7] pt-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-1 items-center justify-center">
                <span className="inline-flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-[0.15em] text-[#52525B]">
                  <span>{selectedTopic ? t.conversation.levelLabel : t.conversation.randomModeLabel}</span>
                  <span
                    className="inline-block h-3.5 w-px rotate-[22deg] bg-gradient-to-b from-transparent via-[#A1A1AA] to-transparent"
                    aria-hidden="true"
                  />
                  <span className="vice-gradient-text-flow">{selectedTopic ? selectedTopic.level : 'A1–A2'}</span>
                </span>
              </div>

              <button
                type="button"
                onClick={() => void handleStart()}
                disabled={starting || (!isOwner && !sandboxAvailable)}
                className="studio-btn-primary inline-flex w-full shrink-0 items-center justify-center gap-2 px-6 py-2.5 text-sm sm:w-auto"
              >
                {starting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : selectedTopicId === 'random' ? (
                  <Shuffle className="h-4 w-4" />
                ) : (
                  <MessageSquare className="h-4 w-4" />
                )}
                <span>
                  <AnimatedEllipsisText
                    text={starting ? t.conversation.startingButton : t.conversation.startButton}
                  />
                </span>
              </button>
            </div>
          </div>

          {/* Right equal-height Lucia visual stage with locked vertical alignment */}
          <div className="studio-frame relative flex min-w-0 flex-col items-center justify-center p-5 text-center sm:p-6 lg:col-span-5">
            <LiquidInkBackdrop topAccent />
            <div className="relative z-10 flex flex-col items-center">
              <MascotAvatar state={starting ? 'thinking' : 'idle'} />
              <div className="habla-wordmark mt-3 pr-1 text-2xl leading-none select-none">Lucia</div>
              <p className="mt-2 flex min-h-[38px] max-w-xs items-center justify-center text-xs leading-relaxed text-[#52525B]">
                <AnimatedEllipsisText
                  text={
                    starting
                      ? t.conversation.luciaStarting
                      : hasFinePointer
                        ? t.conversation.luciaDesktopHint
                        : t.conversation.luciaTouchHint
                  }
                />
              </p>
            </div>
          </div>
        </div>

        {/* Balanced 3-column protocol cards floating on the open canvas */}
        <div className="grid gap-3.5 sm:grid-cols-3 sm:gap-4">
          {t.conversation.steps.map((step) => (
            <div
              key={step.num}
              className="studio-frame studio-interactive-row relative flex flex-col justify-between p-4 text-center sm:p-6 sm:text-left"
            >
              <LiquidInkBackdrop subtle />
              <div className="relative z-10 flex items-center justify-center gap-2 sm:justify-between">
                <span className="h-px flex-1 bg-[#F4F4F5] sm:hidden" aria-hidden="true" />
                <span className="font-mono text-xs font-semibold tracking-[0.16em] vice-gradient-text">
                  {step.num}
                </span>
                <span className="h-px flex-1 bg-[#F4F4F5]" aria-hidden="true" />
              </div>
              <div className="relative z-10 mt-3 sm:mt-4">
                <div className="font-display text-sm font-semibold text-[#09090B] sm:text-base">{step.title}</div>
                <p className="mt-1.5 text-xs leading-relaxed text-[#52525B]">{step.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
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
                <div className="max-w-[85%] rounded-2xl rounded-tr-sm bg-[#09090B] px-4 py-3 text-sm text-white shadow-sm sm:max-w-[75%]">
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
              <div className="studio-interactive-row max-w-[92%] space-y-2.5 rounded-2xl rounded-tl-sm border border-[#E4E4E7] bg-white px-4 py-3.5 shadow-xs sm:max-w-[80%]">
                <div className="flex items-center gap-2">
                  <span className="h-1.5 w-1.5 rounded-full vice-gradient-bg" />
                  <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#6B7280]">
                    LUCIA
                  </span>
                </div>

                <p
                  className={`text-sm leading-relaxed text-[#09090B] transition-all duration-200 ${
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

                  <button
                    type="button"
                    onClick={() => {
                      toggleRevealMessage(message.id);
                      nudge.resetTimer();
                    }}
                    className="studio-btn-secondary inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] sm:px-3 sm:text-xs"
                  >
                    {message.revealed ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    <span>{message.revealed ? t.conversation.hideText : t.conversation.revealText}</span>
                  </button>

                  {message.translationPl && (
                    <button
                      type="button"
                      onClick={() => {
                        toggleTranslationMessage(message.id);
                        nudge.resetTimer();
                      }}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] sm:px-3 sm:text-xs ${
                        message.showTranslation ? 'studio-btn-primary' : 'studio-btn-secondary'
                      }`}
                    >
                      <Languages className="h-3.5 w-3.5" />
                      <span>{message.showTranslation ? t.conversation.hideTranslation : t.conversation.translate}</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}

        {sendingTurn && (
          <div className="studio-enter flex justify-start">
            <div className="inline-flex items-center gap-2 rounded-2xl border border-[#E4E4E7] bg-white px-4 py-3 text-xs font-medium text-[#52525B] shadow-sm">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#EC4899]" />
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
                <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#6B7280]">
                  {t.conversation.reportEyebrow(summary.completedGoalsCount, summary.totalGoalsCount)}
                </div>
                <h3 className="mt-0.5 font-display text-base font-bold text-[#09090B] sm:text-lg">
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
                  <div className="flex items-start gap-2.5 rounded-xl border border-[#FF7A18]/35 bg-[#FF7A18]/[0.07] px-3.5 py-2.5 text-xs text-[#9A3412]">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#FF7A18]" />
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
                          ? 'border-[#8B5CF6]/35 bg-[#8B5CF6]/[0.06] text-[#09090B]'
                          : 'border-[#FF7A18]/30 bg-[#FAFAFA] text-[#52525B]'
                      }`}
                    >
                      {goal.completed ? (
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#8B5CF6]" />
                      ) : (
                        <Circle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#FF7A18]" />
                      )}
                      <div>
                        <div className="font-mono text-[9px] font-semibold uppercase tracking-wider text-[#6B7280]">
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
                      className="space-y-1.5 rounded-xl border border-[#E4E4E7] bg-[#FAFAFA]/70 p-3.5 text-xs"
                    >
                      <span className="inline-block rounded border border-[#E4E4E7] bg-white px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-[#6B7280]">
                        {t.categories[note.category ?? ''] ?? note.category ?? t.conversation.generalCategory}
                      </span>
                      <div className="flex flex-wrap items-baseline gap-1.5 text-[13px]">
                        <span className="text-[#BE185D] line-through decoration-[#EC4899]/50">
                          {note.userMistake || '-'}
                        </span>
                        <span className="font-mono text-[11px] text-[#A1A1AA]">-&gt;</span>
                        <span className="font-semibold text-[#6D28D9]">{note.correctForm || '-'}</span>
                      </div>
                      <p className="leading-relaxed text-[#52525B]">{note.shortRulePl || '-'}</p>
                    </div>
                  ))}
                </div>

                {/* Desktop editorial 4-column table */}
                <div className="hidden overflow-x-auto rounded-xl border border-[#E4E4E7] sm:block">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#E4E4E7] bg-[#FAFAFA] font-mono text-[10px] uppercase tracking-wider text-[#6B7280]">
                      <tr>
                        <th className="px-3.5 py-2.5">{t.conversation.tableCategory}</th>
                        <th className="px-3.5 py-2.5">{t.conversation.tableYouSaid}</th>
                        <th className="px-3.5 py-2.5">{t.conversation.tableBetter}</th>
                        <th className="px-3.5 py-2.5">{t.conversation.tableRule}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E4E4E7] bg-white">
                      {summary.auditNotes.map((note, idx) => (
                        <tr key={idx}>
                          <td className="whitespace-nowrap px-3.5 py-3 font-mono text-[11px] text-[#6B7280]">
                            {t.categories[note.category ?? ''] ?? note.category ?? t.conversation.generalCategory}
                          </td>
                          <td className="px-3.5 py-3 text-[#BE185D] line-through decoration-[#EC4899]/50">
                            {note.userMistake || '-'}
                          </td>
                          <td className="px-3.5 py-3 font-medium text-[#6D28D9]">{note.correctForm || '-'}</td>
                          <td className="px-3.5 py-3 text-[#52525B]">{note.shortRulePl || '-'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            ) : summary.completedGoalsCount >= summary.totalGoalsCount ? (
              <div className="flex items-center gap-2 rounded-xl border border-[#8B5CF6]/30 bg-[#8B5CF6]/[0.06] px-4 py-3 text-sm text-[#09090B]">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#8B5CF6]" />
                <span>{t.conversation.noMistakesComplete}</span>
              </div>
            ) : (
              <div className="rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] px-4 py-3 text-xs text-[#52525B]">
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
