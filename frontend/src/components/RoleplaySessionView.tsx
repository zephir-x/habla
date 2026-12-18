import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  Circle,
  Eye,
  EyeOff,
  Flag,
  Languages,
  Loader2,
  RotateCcw,
  UserRound,
} from 'lucide-react';
import { audioPlayback } from '../api/audioPlayback';
import { api, getFriendlyErrorMessage } from '../api/client';
import { soundEngine } from '../api/soundEngine';
import {
  saveStoredSandboxRoleplay,
  type RoleplayChatMessage,
  type RoleplaySessionSeed,
} from '../api/studioStorage';
import { useResponseNudge } from '../hooks/useResponseNudge';
import { useVoiceSessionAudio } from '../hooks/useVoiceSessionAudio';
import { useI18n } from '../i18n/I18nContext';
import type {
  MascotState,
  RoleplayHistoryMessageDto,
  RoleplaySummaryDto,
  SandboxRoleplayStateDto,
  SilentAuditNoteDto,
} from '../types/api';
import { AnimatedEllipsisText } from './AnimatedEllipsisText';
import { AudioPlayer } from './AudioPlayer';
import { CollapsibleSection } from './CollapsibleSection';
import { LuciaNudgeBubble, SessionPaceSummary } from './LuciaNudgeBubble';
import { MascotAvatar } from './MascotAvatar';
import type { NotificationVariant } from './NotificationDock';
import { InfoHint, StudioTooltip } from './StudioTooltip';
import { VoiceRecorder } from './VoiceRecorder';

interface RoleplaySessionViewProps {
  seed: RoleplaySessionSeed;
  isActive: boolean;
  isOwner: boolean;
  sandboxAvailable: boolean;
  isModalOpen: boolean;
  onRefreshAuth: () => Promise<void>;
  onNotify: (message: string, variant?: NotificationVariant) => void;
  onExit: () => void;
}

// Flat, open-canvas Roleplay stage combining pinned scenario/goals header, borderless chat stream, audit report, and sticky voice dock.
export function RoleplaySessionView({
  seed,
  isActive,
  isOwner,
  sandboxAvailable,
  isModalOpen,
  onRefreshAuth,
  onNotify,
  onExit,
}: RoleplaySessionViewProps) {
  const { lang, t } = useI18n();
  const [completedGoals, setCompletedGoals] = useState<number[]>(seed.completedGoalIndexes);
  const [messages, setMessages] = useState<RoleplayChatMessage[]>(seed.messages);
  const [auditNotes, setAuditNotes] = useState<SilentAuditNoteDto[]>(seed.auditNotes);
  const [summary, setSummary] = useState<RoleplaySummaryDto | null>(null);
  const [mobileDetailsOpen, setMobileDetailsOpen] = useState(false);
  const [mobileGoalsOpen, setMobileGoalsOpen] = useState(false);

  const [sendingTurn, setSendingTurn] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [celebrating, setCelebrating] = useState(false);
  const [nudgeCount, setNudgeCount] = useState(0);

  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const wrapUpNotifiedRef = useRef(false);
  const openingPlayedRef = useRef(false);
  const celebrateTimerRef = useRef<number | null>(null);

  const handleAutoplayBlocked = useCallback(() => {
    onNotify(t.conversation.autoplayBlocked, 'warning');
  }, [onNotify, t.conversation.autoplayBlocked]);

  const { isSpeaking, setIsSpeaking, audioLevel, setAudioLevel, playAutoReply } = useVoiceSessionAudio({
    isActive,
    isRecording,
    onAutoplayBlocked: handleAutoplayBlocked,
  });

  // Defer one macrotask so React StrictMode's immediate dev unmount/remount never aborts the initial play() call.
  useEffect(() => {
    if (openingPlayedRef.current || !seed.autoPlayOpening) {
      return;
    }
    const openingAudio = seed.messages[0]?.audioBase64;
    if (!openingAudio) {
      return;
    }
    const timer = window.setTimeout(() => {
      if (openingPlayedRef.current) {
        return;
      }
      openingPlayedRef.current = true;
      playAutoReply(openingAudio);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [playAutoReply, seed.autoPlayOpening, seed.messages]);

  useEffect(() => {
    return () => {
      if (celebrateTimerRef.current !== null) {
        window.clearTimeout(celebrateTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (messages.length > 1 || summary) {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [messages.length, summary]);

  const canRecordTurn =
    !summary &&
    isActive &&
    !isModalOpen &&
    !sendingTurn &&
    !finishing &&
    !isRecording &&
    !isSpeaking &&
    (isOwner || sandboxAvailable);

  const nudge = useResponseNudge({
    armed: canRecordTurn,
    resetKey: `${seed.scenario.scenarioTitlePl}-${messages.length}`,
    quotes: t.nudge.quotes,
    onNudge: () => {
      setNudgeCount((prev) => prev + 1);
      void soundEngine.playSfx('nudge');
    },
  });

  const mascotState: MascotState = isRecording
    ? 'listening'
    : sendingTurn || finishing
      ? 'thinking'
      : isSpeaking
        ? 'speaking'
        : celebrating
          ? 'happy'
          : nudge.isWaiting
            ? 'waiting'
            : 'idle';

  const handleAudioReady = async (blob: Blob, mimeType: string) => {
    setSendingTurn(true);
    try {
      const formData = new FormData();
      const ext = mimeType.includes('mp4') ? 'm4a' : mimeType.includes('ogg') ? 'ogg' : 'webm';
      formData.append('audio', blob, `turn.${ext}`);
      formData.append('mimeType', mimeType);
      formData.append('uiLang', isOwner ? 'pl' : lang);

      if (isOwner && seed.sessionId) {
        formData.append('sessionId', seed.sessionId);
      } else {
        const recentHistory: RoleplayHistoryMessageDto[] = messages
          .slice(-8)
          .map(({ role, transcript }) => ({ role, transcript }));
        const sandboxState: SandboxRoleplayStateDto = {
          topicId: seed.topicId,
          scenario: seed.scenario,
          completedGoalIndexes: completedGoals,
          history: recentHistory,
        };
        formData.append('sandboxState', JSON.stringify(sandboxState));
      }

      const response = await api.sendRoleplayTurn(formData);
      if (!response.userTranscript.trim()) {
        onNotify(t.conversation.noSpeechNotice, 'warning');
        void onRefreshAuth();
        return;
      }

      const nextMessages: RoleplayChatMessage[] = [
        ...messages,
        { id: crypto.randomUUID(), role: 'User', transcript: response.userTranscript },
        {
          id: crypto.randomUUID(),
          role: 'Assistant',
          transcript: response.assistantReplyEs,
          translationPl: response.assistantReplyPl || undefined,
          audioBase64: response.audioBase64,
          revealed: false,
          showTranslation: false,
        },
      ];
      const nextGoals = Array.from(new Set([...completedGoals, ...response.newlyCompletedGoalIndexes])).sort();
      const nextAuditNotes =
        response.silentAuditNote?.hasError ? [...auditNotes, response.silentAuditNote] : auditNotes;

      setMessages(nextMessages);
      setCompletedGoals(nextGoals);
      setAuditNotes(nextAuditNotes);

      if (
        (response.conversationShouldWrapUp || nextGoals.length >= seed.scenario.goalsPl.length) &&
        !wrapUpNotifiedRef.current
      ) {
        wrapUpNotifiedRef.current = true;
        onNotify(t.conversation.goalsWrapUpNotice, 'success');
      }

      if (response.newlyCompletedGoalIndexes.length > 0) {
        setCelebrating(true);
        void soundEngine.playSfx('goal');
        if (celebrateTimerRef.current !== null) {
          window.clearTimeout(celebrateTimerRef.current);
        }
        celebrateTimerRef.current = window.setTimeout(() => setCelebrating(false), 2600);
      }

      if (!isOwner) {
        saveStoredSandboxRoleplay({
          topicId: seed.topicId,
          topicTitle: seed.topicTitle,
          scenario: seed.scenario,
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
    if (finishing) {
      return;
    }
    audioPlayback.stop();
    setFinishing(true);
    try {
      const result = await api.finishRoleplay({
        sessionId: isOwner ? seed.sessionId : null,
        sandboxAuditNotes: isOwner ? null : auditNotes,
        sandboxGoalsPl: isOwner ? null : seed.scenario.goalsPl,
        sandboxCompletedGoalIndexes: isOwner ? null : completedGoals,
      });
      setSummary(result);
      if (!isOwner) {
        saveStoredSandboxRoleplay(null);
      }
      const allDone = result.totalGoalsCount > 0 && result.completedGoalsCount >= result.totalGoalsCount;
      if (allDone && result.totalMistakes === 0) {
        setCelebrating(true);
      }
      void soundEngine.playSfx(allDone && result.totalMistakes <= 1 ? 'finish-happy' : 'finish-neutral');
    } catch (err) {
      onNotify(getFriendlyErrorMessage(err, lang), 'error');
    } finally {
      setFinishing(false);
    }
  };

  const handleExit = () => {
    audioPlayback.stop();
    saveStoredSandboxRoleplay(null);
    onExit();
  };

  const updateMessage = (id: string, patch: Partial<RoleplayChatMessage>) => {
    setMessages((prev) => prev.map((msg) => (msg.id === id ? { ...msg, ...patch } : msg)));
  };

  const totalGoals = seed.scenario.goalsPl.length;
  const completedCount = completedGoals.length;

  const renderGoalsList = () => (
    <ul className="grid gap-2.5 sm:grid-cols-3 sm:gap-5">
      {seed.scenario.goalsPl.map((goal, idx) => {
        const done = completedGoals.includes(idx);
        return (
          <li
            key={idx}
            data-active={done ? 'true' : undefined}
            className="editorial-rail flex items-start gap-2 py-0.5 text-left text-xs leading-snug"
          >
            {done ? (
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-vice-violet" aria-hidden="true" />
            ) : (
              <Circle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-icon" aria-hidden="true" />
            )}
            <span className={done ? 'text-ink-subtle line-through decoration-vice-violet/60' : 'text-ink-strong'}>
              {goal}
            </span>
          </li>
        );
      })}
    </ul>
  );

  return (
    <div className="studio-blur-reveal mx-auto flex min-h-[calc(100dvh-9.5rem)] w-full max-w-6xl flex-col px-3.5 sm:px-6">
      {/* Flat editorial mission header directly over open canvas (no heavy card wrapper) */}
      <header className="relative border-b border-hairline pb-4 sm:pb-5">
        <div className="mb-3 h-0.5 w-full vice-gradient-flow opacity-85" aria-hidden="true" />

        {/* Compact mobile action bar */}
        <div className="mb-3 flex items-center justify-between gap-2 sm:hidden">
          <span className="min-w-0 truncate font-mono text-[10px] font-semibold tracking-[0.14em] uppercase text-ink-subtle">
            {seed.topicTitle}
          </span>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={handleExit}
              aria-label={t.mission.changeTopic}
              className="studio-btn-secondary inline-flex items-center justify-center p-2"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            {!summary && (
              <button
                type="button"
                onClick={() => void handleFinish()}
                disabled={finishing || sendingTurn}
                className="studio-btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px]"
              >
                {finishing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Flag className="h-3.5 w-3.5" />}
                <span>{t.mission.finishAndReport}</span>
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-col items-center gap-3 text-center sm:flex-row sm:items-center sm:gap-5 sm:text-left">
          <div className="shrink-0">
            <MascotAvatar state={mascotState} audioLevel={audioLevel} compact />
          </div>

          <div className="min-w-0 w-full flex-1 space-y-1.5">
            <div className="hidden items-center justify-between gap-3 sm:flex">
              <span className="truncate font-mono text-[10px] font-semibold tracking-[0.16em] uppercase text-ink-subtle">
                {seed.topicTitle}
              </span>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={handleExit}
                  className="studio-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t.mission.changeTopic}</span>
                </button>
                {!summary && (
                  <StudioTooltip content={t.tooltips.finishReportBody} preferredSide="bottom">
                    <button
                      type="button"
                      onClick={() => void handleFinish()}
                      disabled={finishing || sendingTurn}
                      className="studio-btn-primary inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs"
                    >
                      {finishing ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <Flag className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      <span>{t.mission.finishAndReport}</span>
                    </button>
                  </StudioTooltip>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
              <h1 className="font-display text-lg font-bold tracking-tight text-balance text-ink sm:text-xl">
                {seed.scenario.scenarioTitlePl}
              </h1>
              <span className="inline-flex items-center gap-1 font-mono text-[10.5px] font-medium text-ink-muted">
                <span className="studio-nav-slash mr-1 hidden h-3! sm:inline-block" aria-hidden="true" />
                <UserRound className="h-3 w-3 text-vice-pink" aria-hidden="true" />
                <span>{seed.scenario.aiRole}</span>
              </span>
            </div>

            <p className="hidden max-w-3xl text-xs leading-relaxed text-pretty text-ink-muted sm:block sm:text-[13px]">
              {seed.scenario.settingPl}
            </p>

            {/* Compact mobile toggle for scene description */}
            <div className="sm:hidden">
              <button
                type="button"
                onClick={() => setMobileDetailsOpen((prev) => !prev)}
                aria-expanded={mobileDetailsOpen}
                className="inline-flex items-center gap-1 font-mono text-[10px] tracking-[0.14em] uppercase text-ink-subtle"
              >
                <span>{mobileDetailsOpen ? t.mission.hideSetting : t.mission.showSetting}</span>
                <ChevronDown
                  className={`h-3 w-3 transition-transform duration-300 ${mobileDetailsOpen ? 'rotate-180' : ''}`}
                />
              </button>
              <CollapsibleSection isOpen={mobileDetailsOpen}>
                <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-ink-muted">
                  {seed.scenario.settingPl}
                </p>
              </CollapsibleSection>
            </div>

            <LuciaNudgeBubble message={nudge.nudgeMessage} centered reserveSpace={!summary} />
          </div>
        </div>

        {/* Mission goals strip — collapsible on mobile so chat stays visible immediately */}
        <div className="mt-3.5 border-t border-hairline/75 pt-3">
          <button
            type="button"
            onClick={() => setMobileGoalsOpen((prev) => !prev)}
            aria-expanded={mobileGoalsOpen}
            className="flex w-full items-center justify-between text-left sm:pointer-events-none"
          >
            <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold tracking-[0.16em] uppercase text-ink-subtle">
              <span>{t.mission.goalsHeading}</span>
              <span className="pointer-events-auto hidden sm:inline-flex">
                <InfoHint
                  heading={t.tooltips.missionGoalsHeading}
                  content={t.tooltips.missionGoalsBody}
                  ariaLabel={t.a11y.moreInfoAria(t.mission.goalsHeading)}
                  preferredSide="top"
                />
              </span>
            </span>
            <span className="inline-flex items-center gap-1.5 font-mono text-[10.5px] font-semibold tabular-nums text-ink">
              <span>
                {completedCount} / {totalGoals}
              </span>
              <ChevronDown
                className={`h-3.5 w-3.5 text-ink-subtle transition-transform duration-300 sm:hidden ${
                  mobileGoalsOpen ? 'rotate-180' : ''
                }`}
              />
            </span>
          </button>

          <div className="hidden pt-2.5 sm:block">{renderGoalsList()}</div>
          <div className="sm:hidden">
            <CollapsibleSection isOpen={mobileGoalsOpen}>
              <div className="pt-2.5">{renderGoalsList()}</div>
            </CollapsibleSection>
          </div>
        </div>
      </header>

      {/* Open-canvas borderless conversation stream */}
      <section className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-5 py-6 sm:gap-6 sm:py-8">
        {messages.map((msg) =>
          msg.role === 'User' ? (
            <div key={msg.id} className="studio-enter flex justify-end">
              <div className="max-w-[86%] rounded-2xl rounded-tr-sm bg-ink px-4 py-3 text-sm text-white shadow-sm sm:max-w-[72%] sm:px-5 sm:py-3.5">
                <div className="mb-1 font-mono text-[9.5px] tracking-[0.16em] uppercase text-zinc-400">
                  {t.conversation.userBubbleLabel}
                </div>
                <p className="leading-relaxed">{msg.transcript}</p>
              </div>
            </div>
          ) : (
            <div key={msg.id} className="studio-enter flex justify-start">
              <div className="editorial-rail w-full space-y-2.5 py-1 sm:w-auto sm:max-w-[78%] sm:pl-5">
                <div className="flex items-center gap-2">
                  <span className="h-1.5 w-1.5 rounded-full vice-gradient-bg" aria-hidden="true" />
                  <span className="font-mono text-[10px] font-semibold tracking-[0.16em] uppercase text-ink-subtle">
                    LUCIA
                  </span>
                </div>

                <p
                  className={`text-[15px] leading-relaxed text-ink transition-all duration-200 sm:text-base ${
                    msg.revealed ? '' : 'blur-[6px] select-none'
                  }`}
                >
                  {msg.transcript}
                </p>

                {msg.translationPl && (
                  <CollapsibleSection isOpen={Boolean(msg.showTranslation)}>
                    <p className="pt-0.5 text-xs leading-relaxed font-medium italic vice-gradient-text sm:text-[13px]">
                      {msg.translationPl}
                    </p>
                  </CollapsibleSection>
                )}

                <div className="flex flex-wrap items-center gap-1 pt-1 sm:gap-1.5">
                  <AudioPlayer
                    audioBase64={msg.audioBase64}
                    spanishText={msg.transcript}
                    isOwner={isOwner}
                    onAudioLoaded={(audioBase64) => updateMessage(msg.id, { audioBase64 })}
                    onSpeakingChange={setIsSpeaking}
                    onAudioLevelChange={setAudioLevel}
                    onError={(errorMsg) => onNotify(errorMsg, 'error')}
                  />

                  <StudioTooltip content={t.tooltips.revealTextBody}>
                    <button
                      type="button"
                      onClick={() => {
                        updateMessage(msg.id, { revealed: !msg.revealed });
                        nudge.resetTimer();
                      }}
                      aria-label={msg.revealed ? t.conversation.hideText : t.conversation.revealText}
                      aria-pressed={Boolean(msg.revealed)}
                      className="studio-btn-secondary inline-flex shrink-0 items-center gap-1 px-2 py-1.5 text-[11px] whitespace-nowrap sm:gap-1.5 sm:px-3 sm:text-xs"
                    >
                      {msg.revealed ? (
                        <EyeOff className="h-3 w-3 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
                      ) : (
                        <Eye className="h-3 w-3 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
                      )}
                      <span className="sm:hidden">{t.conversation.textShort}</span>
                      <span className="hidden sm:inline">
                        {msg.revealed ? t.conversation.hideText : t.conversation.revealText}
                      </span>
                    </button>
                  </StudioTooltip>

                  {msg.translationPl && (
                    <StudioTooltip content={t.tooltips.translateBody}>
                      <button
                        type="button"
                        onClick={() => {
                          updateMessage(msg.id, { showTranslation: !msg.showTranslation });
                          nudge.resetTimer();
                        }}
                        aria-label={msg.showTranslation ? t.conversation.hideTranslation : t.conversation.translate}
                        aria-pressed={Boolean(msg.showTranslation)}
                        className={`inline-flex shrink-0 items-center gap-1 px-2 py-1.5 text-[11px] whitespace-nowrap sm:gap-1.5 sm:px-3 sm:text-xs ${
                          msg.showTranslation ? 'studio-btn-primary' : 'studio-btn-secondary'
                        }`}
                      >
                        <Languages className="h-3 w-3 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
                        <span className="sm:hidden">{t.conversation.translate}</span>
                        <span className="hidden sm:inline">
                          {msg.showTranslation ? t.conversation.hideTranslation : t.conversation.translate}
                        </span>
                      </button>
                    </StudioTooltip>
                  )}
                </div>
              </div>
            </div>
          ),
        )}

        {sendingTurn && (
          <div className="studio-enter editorial-rail flex items-center gap-2 py-1 text-xs font-medium text-ink-muted" role="status" aria-live="polite">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-vice-pink" aria-hidden="true" />
            <AnimatedEllipsisText text={t.conversation.processingTurn} />
          </div>
        )}

        {/* Framed editorial post-session report matching Studio's obsidian/light contrast language */}
        {summary && (
          <article className="home-mockup-light studio-enter mt-4">
            <div className="m-[1.5px] overflow-hidden rounded-[18.5px] bg-white">
              {/* Obsidian header & 3-column KPI strip */}
              <div data-surface="dark" className="home-dark-atmosphere px-5 py-6 text-white sm:px-7 sm:py-7">
                <div className="flex flex-col items-center justify-between gap-4 text-center sm:flex-row sm:text-left">
                  <div className="space-y-1">
                    <span className="font-mono text-[10px] font-semibold tracking-[0.18em] uppercase text-zinc-400">
                      {t.conversation.reportEyebrow(summary.completedGoalsCount, summary.totalGoalsCount)}
                    </span>
                    <h2 className="font-display text-xl leading-snug font-bold tracking-tight text-balance text-white sm:text-2xl">
                      {summary.totalGoalsCount > 0 && summary.completedGoalsCount < summary.totalGoalsCount ? (
                        t.conversation.reportIncompleteTitle(summary.completedGoalsCount, summary.totalGoalsCount)
                      ) : summary.totalMistakes === 0 ? (
                        <span className="vice-gradient-text">{t.conversation.reportFlawlessTitle}</span>
                      ) : (
                        t.conversation.reportCompletedWithNotes(summary.totalMistakes)
                      )}
                    </h2>
                  </div>

                  <button
                    type="button"
                    onClick={handleExit}
                    className="studio-btn-primary inline-flex w-full shrink-0 items-center justify-center gap-2 px-5 py-2.5 text-xs sm:w-auto"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t.conversation.newScenario}</span>
                  </button>
                </div>

                <div className="mt-5 grid grid-cols-3 divide-x divide-white/12 border-t border-white/12 pt-4 text-center">
                  <div>
                    <div
                      className={`font-mono text-lg font-bold tabular-nums sm:text-xl ${
                        summary.totalGoalsCount > 0 && summary.completedGoalsCount >= summary.totalGoalsCount
                          ? 'vice-gradient-text-flow'
                          : 'text-white'
                      }`}
                    >
                      {summary.completedGoalsCount} / {summary.totalGoalsCount}
                    </div>
                    <div className="mt-0.5 font-mono text-[9.5px] tracking-[0.14em] uppercase text-zinc-400">
                      {t.conversation.reportGoalsMetric}
                    </div>
                  </div>
                  <div>
                    <div className="font-mono text-lg font-bold tabular-nums text-white sm:text-xl">
                      {summary.totalMistakes}
                    </div>
                    <div className="mt-0.5 font-mono text-[9.5px] tracking-[0.14em] uppercase text-zinc-400">
                      {t.conversation.reportMistakesMetric}
                    </div>
                  </div>
                  <div>
                    <div
                      className={`font-mono text-lg font-bold tabular-nums sm:text-xl ${
                        nudgeCount === 0 ? 'text-white' : 'text-vice-orange'
                      }`}
                    >
                      {nudgeCount}
                    </div>
                    <div className="mt-0.5 font-mono text-[9.5px] tracking-[0.14em] uppercase text-zinc-400">
                      {t.conversation.reportPausesMetric}
                    </div>
                  </div>
                </div>
              </div>

              {/* Clean light body: goals, unified status notes, and audit list */}
              <div className="space-y-5 p-5 sm:space-y-6 sm:p-7">
                {summary.goals.length > 0 && (
                  <ul className="grid gap-2.5 sm:grid-cols-3 sm:gap-3">
                    {summary.goals.map((goal, idx) => (
                      <li
                        key={idx}
                        className={`flex items-start gap-2.5 rounded-xl px-3.5 py-3 text-xs leading-snug ${
                          goal.completed ? 'bg-vice-violet/7 text-ink' : 'bg-surface-soft text-ink-muted'
                        }`}
                      >
                        {goal.completed ? (
                          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-vice-violet" aria-hidden="true" />
                        ) : (
                          <Circle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-icon" aria-hidden="true" />
                        )}
                        <div>
                          <div className="font-mono text-[9px] font-semibold tracking-[0.14em] uppercase text-ink-subtle">
                            {goal.completed ? t.conversation.goalDone : t.conversation.goalMissed}
                          </div>
                          <div className="mt-0.5">{goal.goalPl}</div>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}

                {(nudge.enabled || nudgeCount > 0 || summary.completedGoalsCount < summary.totalGoalsCount) && (
                  <div
                    className={`grid gap-3 ${
                      (nudge.enabled || nudgeCount > 0) && summary.completedGoalsCount < summary.totalGoalsCount
                        ? 'sm:grid-cols-2'
                        : ''
                    }`}
                  >
                    <SessionPaceSummary nudgeCount={nudgeCount} timerEnabled={nudge.enabled} />
                    {summary.completedGoalsCount < summary.totalGoalsCount && (
                      <div className="flex items-start gap-2.5 rounded-xl border border-hairline bg-canvas px-4 py-3 text-xs leading-relaxed text-ink-muted">
                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-vice-orange" aria-hidden="true" />
                        <span>
                          {t.conversation.missedGoalsWarning(summary.totalGoalsCount - summary.completedGoalsCount)}
                        </span>
                      </div>
                    )}
                  </div>
                )}

                {summary.auditNotes.length > 0 ? (
                  <div className="divide-y divide-hairline border-t border-hairline">
                    <div className="hidden py-2.5 font-mono text-[10px] font-semibold tracking-[0.14em] uppercase text-ink-subtle sm:grid sm:grid-cols-[120px_1fr_1fr_1.4fr] sm:gap-4">
                      <span>{t.conversation.tableCategory}</span>
                      <span>{t.conversation.tableYouSaid}</span>
                      <span>{t.conversation.tableBetter}</span>
                      <span>{t.conversation.tableRule}</span>
                    </div>
                    {summary.auditNotes.map((note, idx) => (
                      <div
                        key={idx}
                        className="grid gap-1.5 py-3.5 text-xs sm:grid-cols-[120px_1fr_1fr_1.4fr] sm:items-baseline sm:gap-4"
                      >
                        <span className="font-mono text-[10px] tracking-wider uppercase text-ink-subtle">
                          {t.categories[note.category ?? ''] ?? note.category ?? t.conversation.generalCategory}
                        </span>
                        <span className="text-vice-pink-deep line-through decoration-vice-pink/50">
                          {note.userMistake || '-'}
                        </span>
                        <span className="font-semibold text-vice-violet-deep">{note.correctForm || '-'}</span>
                        <span className="leading-relaxed text-ink-muted">{note.shortRulePl || '-'}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="flex items-center justify-center gap-2 border-t border-hairline pt-4 text-center text-xs text-ink-muted sm:justify-start sm:text-left sm:text-[13px]">
                    <CheckCircle2
                      className={`h-4 w-4 shrink-0 ${
                        summary.completedGoalsCount >= summary.totalGoalsCount ? 'text-vice-violet' : 'text-ink-icon'
                      }`}
                      aria-hidden="true"
                    />
                    <span>
                      {summary.completedGoalsCount >= summary.totalGoalsCount
                        ? t.conversation.noMistakesComplete
                        : t.conversation.noMistakesSoFar}
                    </span>
                  </div>
                )}
              </div>
            </div>
          </article>
        )}

        <div ref={chatEndRef} />
      </section>

      {/* Sticky bottom voice console — full-bleed thumb dock on mobile, crisp floating island on desktop */}
      {!summary && (
        <footer className="sticky bottom-0 z-20 -mx-3.5 border-t border-hairline bg-canvas/95 px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] backdrop-blur-sm sm:bottom-4 sm:mx-auto sm:w-full sm:max-w-4xl sm:rounded-2xl sm:border sm:bg-white/95 sm:px-6 sm:py-3.5 sm:shadow-[0_18px_42px_-26px_rgba(9,9,11,0.28)]">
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
