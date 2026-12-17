import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  ChevronRight,
  Lightbulb,
  Loader2,
  RotateCcw,
  Zap,
} from 'lucide-react';
import { audioPlayback } from '../api/audioPlayback';
import { api, getFriendlyErrorMessage } from '../api/client';
import { soundEngine } from '../api/soundEngine';
import { AnimatedEllipsisText } from '../components/AnimatedEllipsisText';
import { AudioPlayer } from '../components/AudioPlayer';
import { GrammarCard } from '../components/GrammarCard';
import { LiquidInkBackdrop } from '../components/LiquidInkBackdrop';
import { LuciaNudgeBubble, SessionPaceSummary } from '../components/LuciaNudgeBubble';
import { MascotAvatar } from '../components/MascotAvatar';
import { ModeSetupView } from '../components/ModeSetupView';
import type { NotificationVariant } from '../components/NotificationDock';
import { InfoHint, StudioTooltip } from '../components/StudioTooltip';
import { VoiceRecorder } from '../components/VoiceRecorder';
import { useHasFinePointer } from '../hooks/useHasFinePointer';
import { useResponseNudge } from '../hooks/useResponseNudge';
import { useVoiceSessionAudio } from '../hooks/useVoiceSessionAudio';
import { useI18n } from '../i18n/I18nContext';
import type {
  DrillEvaluateResponse,
  DrillItemDto,
  MascotState,
  TopicDto,
} from '../types/api';

interface DrillPageProps {
  topics: TopicDto[];
  isActive: boolean;
  isOwner: boolean;
  sandboxAvailable: boolean;
  isModalOpen: boolean;
  onRefreshAuth: () => Promise<void>;
  onNotify: (message: string, variant?: NotificationVariant) => void;
}

interface ScoreTracker {
  perfect: number;
  almost: number;
  incorrect: number;
}

interface StoredDrillSession {
  isOwner: boolean;
  sessionId: string | null;
  topicTitle: string;
  items: DrillItemDto[];
  currentIndex: number;
  evaluation: DrillEvaluateResponse | null;
  score: ScoreTracker;
  completed: boolean;
}

const DRILL_STORAGE_KEY = 'habla_drill_session_v1';

function loadDrillSession(expectedOwner: boolean): StoredDrillSession | null {
  try {
    const raw = sessionStorage.getItem(DRILL_STORAGE_KEY);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as StoredDrillSession;
    return parsed.isOwner === expectedOwner ? parsed : null;
  } catch {
    return null;
  }
}

function saveDrillSession(state: StoredDrillSession | null): void {
  try {
    if (!state) {
      sessionStorage.removeItem(DRILL_STORAGE_KEY);
      return;
    }
    // Strip Base64 MP3 from sessionStorage; AudioPlayer lazily hydrates audio via /api/tts/replay if replayed.
    const lightweight: StoredDrillSession = {
      ...state,
      evaluation: state.evaluation ? { ...state.evaluation, audioBase64: '' } : null,
    };
    sessionStorage.setItem(DRILL_STORAGE_KEY, JSON.stringify(lightweight));
  } catch {
    // Ignore storage quota errors cleanly.
  }
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

// Open-canvas Voice Drill studio with transparent page header, liquid-ink setup cards, pinned prompt stage, and full-page evaluation flow.
export function DrillPage({
  topics,
  isActive,
  isOwner,
  sandboxAvailable,
  isModalOpen,
  onRefreshAuth,
  onNotify,
}: DrillPageProps) {
  const [selectedTopicId, setSelectedTopicId] = useState<string>('random');
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [activeTopicTitle, setActiveTopicTitle] = useState<string>('');
  const [items, setItems] = useState<DrillItemDto[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [showHint, setShowHint] = useState(false);
  const [evaluation, setEvaluation] = useState<DrillEvaluateResponse | null>(null);
  const [score, setScore] = useState<ScoreTracker>({ perfect: 0, almost: 0, incorrect: 0 });
  const [completed, setCompleted] = useState(false);

  const [starting, setStarting] = useState(false);
  const [evaluating, setEvaluating] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [nudgeCount, setNudgeCount] = useState(0);
  const hasFinePointer = useHasFinePointer();
  const { lang, t } = useI18n();

  const handleAutoplayBlocked = useCallback(() => {
    onNotify(t.practice.autoplayBlocked, 'warning');
  }, [onNotify, t.practice.autoplayBlocked]);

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

  // Restore active drill series from sessionStorage on initial mount if matching current access mode.
  useEffect(() => {
    if (items.length > 0) {
      return;
    }
    const restored = loadDrillSession(isOwner);
    if (restored && restored.items.length > 0) {
      setSessionId(restored.sessionId);
      setActiveTopicTitle(restored.topicTitle);
      setItems(restored.items);
      setCurrentIndex(restored.currentIndex);
      setEvaluation(restored.evaluation);
      setScore(restored.score);
      setCompleted(restored.completed);
    }
  }, [isOwner, items.length]);

  const currentItem = items[currentIndex] ?? null;

  const handleNextCard = useCallback(() => {
    audioPlayback.stop();
    setEvaluation(null);
    setShowHint(false);

    const nextIsCompleted = currentIndex + 1 >= items.length;
    const nextIndex = nextIsCompleted ? currentIndex : currentIndex + 1;

    if (nextIsCompleted) {
      setCompleted(true);
      const accuracy = items.length > 0 ? score.perfect / items.length : 0;
      void soundEngine.playSfx(accuracy >= 0.65 ? 'finish-happy' : 'finish-neutral');
    } else {
      setCurrentIndex(nextIndex);
    }

    saveDrillSession({
      isOwner,
      sessionId,
      topicTitle: activeTopicTitle,
      items,
      currentIndex: nextIndex,
      evaluation: null,
      score,
      completed: nextIsCompleted,
    });
  }, [activeTopicTitle, currentIndex, isOwner, items, score, sessionId]);

  // Enter shortcut advances immediately after evaluation reveal (strictly gated by isActive).
  useEffect(() => {
    if (!isActive) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Enter' || !evaluation || completed || isModalOpen) {
        return;
      }
      if (isEditableElement(event.target)) {
        return;
      }
      event.preventDefault();
      handleNextCard();
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [completed, evaluation, handleNextCard, isActive, isModalOpen]);

  const canRecordPrompt =
    items.length > 0 &&
    !completed &&
    !evaluation &&
    !evaluating &&
    !starting &&
    !isRecording &&
    !isSpeaking &&
    isActive &&
    !isModalOpen &&
    (isOwner || sandboxAvailable);

  const nudge = useResponseNudge({
    armed: canRecordPrompt,
    resetKey: `${activeTopicTitle}-${currentIndex}`,
    quotes: t.nudge.quotes,
    onNudge: () => {
      setNudgeCount((prev) => prev + 1);
      void soundEngine.playSfx('nudge');
    },
  });

  const mascotState: MascotState = isRecording
    ? 'listening'
    : starting || evaluating
      ? 'thinking'
      : isSpeaking
        ? 'speaking'
        : evaluation?.verdict === 'perfect' || completed
          ? 'happy'
          : nudge.isWaiting
            ? 'waiting'
            : 'idle';

  const handleStart = async () => {
    if (starting) {
      return;
    }
    if (!isOwner && !sandboxAvailable) {
      onNotify(t.practice.demoLimitNotice, 'warning');
      return;
    }

    audioPlayback.unlock();
    setStarting(true);
    setEvaluation(null);
    setCompleted(false);
    setShowHint(false);
    setNudgeCount(0);
    const freshScore: ScoreTracker = { perfect: 0, almost: 0, incorrect: 0 };
    setScore(freshScore);
    saveDrillSession(null);

    try {
      const topicId = selectedTopicId === 'random' ? null : Number(selectedTopicId);
      const response = await api.startDrill({ topicId, uiLang: isOwner ? 'pl' : lang });
      setSessionId(response.sessionId);
      setActiveTopicTitle(response.topicTitle);
      setItems(response.items);
      setCurrentIndex(0);

      saveDrillSession({
        isOwner,
        sessionId: response.sessionId,
        topicTitle: response.topicTitle,
        items: response.items,
        currentIndex: 0,
        evaluation: null,
        score: freshScore,
        completed: false,
      });

      void onRefreshAuth();
    } catch (err) {
      onNotify(getFriendlyErrorMessage(err, lang), 'error');
    } finally {
      setStarting(false);
    }
  };

  const handleAudioReady = async (blob: Blob, mimeType: string) => {
    if (!currentItem) {
      return;
    }

    setEvaluating(true);

    try {
      const formData = new FormData();
      const extension = mimeType.includes('mp4') ? 'm4a' : mimeType.includes('ogg') ? 'ogg' : 'webm';
      formData.append('audio', blob, `drill.${extension}`);
      formData.append('mimeType', mimeType);
      formData.append('polishPrompt', currentItem.polishPrompt);
      formData.append('referenceSpanish', currentItem.referenceSpanish);
      formData.append('uiLang', isOwner ? 'pl' : lang);

      if (currentItem.targetWeakSpotId !== null && currentItem.targetWeakSpotId !== undefined) {
        formData.append('targetWeakSpotId', String(currentItem.targetWeakSpotId));
      }

      if (isOwner && sessionId) {
        formData.append('sessionId', sessionId);
        formData.append('isLastItem', String(currentIndex + 1 >= items.length));
      }

      const result = await api.evaluateDrill(formData);

      // Do not penalize score or lock the card when no speech was detected - invite a clean retry on the same prompt.
      if (result.verdict === 'no_speech' || !result.userTranscript.trim()) {
        onNotify(result.feedbackPl || t.practice.noSpeechNotice, 'warning');
        void onRefreshAuth();
        return;
      }

      const nextScore: ScoreTracker = {
        ...score,
        [result.verdict]: score[result.verdict] + 1,
      };
      setEvaluation(result);
      setScore(nextScore);

      saveDrillSession({
        isOwner,
        sessionId,
        topicTitle: activeTopicTitle,
        items,
        currentIndex,
        evaluation: result,
        score: nextScore,
        completed: false,
      });

      const sfxName =
        result.verdict === 'perfect'
          ? 'drill-perfect'
          : result.verdict === 'almost'
            ? 'drill-almost'
            : 'drill-incorrect';
      void soundEngine.playSfx(sfxName);

      window.setTimeout(() => {
        playAutoReply(result.audioBase64);
      }, 110);

      void onRefreshAuth();
    } catch (err) {
      onNotify(getFriendlyErrorMessage(err, lang), 'error');
    } finally {
      setEvaluating(false);
    }
  };

  const handleReset = () => {
    audioPlayback.stop();
    if (isOwner && sessionId && !completed) {
      void api.finishDrill({ sessionId }).catch(() => {});
    }
    setSessionId(null);
    setItems([]);
    setCurrentIndex(0);
    setEvaluation(null);
    setCompleted(false);
    setShowHint(false);
    setNudgeCount(0);
    saveDrillSession(null);
  };

  if (items.length === 0) {
    return (
      <ModeSetupView
        viewKey="drill-setup"
        selectId="drill-topic-select"
        eyebrow={t.practice.eyebrow}
        title={t.practice.title}
        badgeLabel={t.practice.badgeLabel}
        badgeValue={t.practice.badgeValue}
        intro={t.practice.intro}
        topicLabel={t.practice.topicLabel}
        emptyScopeHint={t.practice.emptyScopeHint}
        levelLabel={t.practice.levelLabel}
        randomModeLabel={t.practice.randomModeLabel}
        startButton={t.practice.startButton}
        startingButton={t.practice.startingButton}
        startIcon={<Zap className="h-4 w-4" />}
        luciaHint={
          starting
            ? t.practice.luciaStarting
            : hasFinePointer
              ? t.practice.luciaDesktopHint
              : t.practice.luciaTouchHint
        }
        steps={t.practice.steps}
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

  if (completed) {
    return (
      <div key="drill-summary" className="studio-blur-reveal space-y-5 sm:space-y-6">
        <header className="flex flex-col items-center space-y-2 text-center md:items-start md:text-left">
          <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-subtle sm:text-[11px]">
            {t.practice.summaryEyebrow(activeTopicTitle)}
          </div>
          <h2 className="font-display text-xl font-bold tracking-tight text-ink sm:text-3xl">
            {t.practice.summaryTitle}
          </h2>
          <div className="h-0.5 w-16 rounded-full vice-gradient-flow" aria-hidden="true" />
        </header>

        <div className="studio-frame relative flex flex-col items-center justify-center px-4 py-8 text-center sm:px-6 sm:py-12">
          <LiquidInkBackdrop topAccent />

          <div className="relative z-10 flex w-full flex-col items-center">
            <div className="mb-5">
              <MascotAvatar state="happy" />
            </div>

            <div className="grid w-full max-w-xl grid-cols-3 gap-2 sm:gap-3">
              <div className="studio-interactive-row rounded-xl border border-ink bg-ink p-3 text-white sm:p-4">
                <div className="font-mono text-xl font-bold vice-gradient-text sm:text-2xl">{score.perfect}</div>
                <div className="mt-0.5 font-mono text-[9px] uppercase tracking-wider text-zinc-300 sm:text-[10px]">
                  {t.practice.perfectLabel}
                </div>
              </div>
              <div className="studio-interactive-row rounded-xl border border-hairline bg-canvas p-3 sm:p-4">
                <div className="font-mono text-xl font-bold text-ink sm:text-2xl">{score.almost}</div>
                <div className="mt-0.5 font-mono text-[9px] uppercase tracking-wider text-ink-muted sm:text-[10px]">
                  {t.practice.almostLabel}
                </div>
              </div>
              <div className="studio-interactive-row rounded-xl border border-hairline bg-white p-3 sm:p-4">
                <div className="font-mono text-xl font-bold text-ink-muted sm:text-2xl">{score.incorrect}</div>
                <div className="mt-0.5 font-mono text-[9px] uppercase tracking-wider text-ink-subtle sm:text-[10px]">
                  {t.practice.improveLabel}
                </div>
              </div>
            </div>

            <div className="mt-4 flex w-full justify-center">
              <SessionPaceSummary nudgeCount={nudgeCount} timerEnabled={nudge.enabled} centered />
            </div>

            <div className="mt-6 flex w-full flex-col justify-center gap-2.5 sm:mt-7 sm:w-auto sm:flex-row sm:flex-wrap sm:gap-3">
              <button
                type="button"
                onClick={() => void handleStart()}
                className="studio-btn-primary inline-flex w-full items-center justify-center gap-2 px-5 py-2.5 text-sm sm:w-auto"
              >
                <Zap className="h-4 w-4" />
                <span>{t.practice.newSeries}</span>
              </button>
              <button
                type="button"
                onClick={handleReset}
                className="studio-btn-secondary inline-flex w-full items-center justify-center gap-2 px-4 py-2.5 text-sm sm:w-auto"
              >
                <RotateCcw className="h-4 w-4" />
                <span>{t.practice.changeTopic}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const progressPercent = ((currentIndex + (evaluation ? 1 : 0)) / items.length) * 100;

  return (
    <div key="drill-active" className="studio-blur-reveal space-y-5">
      {/* Standalone top Drill stage in natural document flow so evaluation cards never slide beneath Lucia */}
      <header className="studio-frame vice-hairline-top overflow-hidden">
        <div
          className="studio-ambient-orb pointer-events-none absolute -top-12 -left-10 h-44 w-44 rounded-full"
          aria-hidden="true"
        />

        {/* Telemetry bar with optically centered score indicator dots/ring */}
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 border-b border-surface-soft px-4 py-2.5 sm:px-6">
          <div className="flex items-center gap-2 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-subtle">
            <span>{t.practice.activeEyebrow}</span>
            <span className="text-hairline-strong">/</span>
            <span className="truncate text-ink">{activeTopicTitle}</span>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <div className="inline-flex items-center gap-1">
              <div
                className="inline-flex h-7 items-center divide-x divide-hairline rounded-full border border-hairline bg-canvas font-mono text-[10px] leading-none sm:text-[11px]"
                aria-label={t.practice.scoreAria(score.perfect, score.almost, score.incorrect)}
              >
                <span className="inline-flex h-full items-center gap-1 px-2 leading-none text-ink sm:gap-1.5 sm:px-2.5">
                  <span className="block h-2 w-2 shrink-0 rounded-full vice-gradient-bg" aria-hidden="true" />
                  <strong className="leading-none font-semibold tabular-nums">{score.perfect}</strong>
                </span>
                <span className="inline-flex h-full items-center gap-1 px-2 leading-none text-ink-muted sm:gap-1.5 sm:px-2.5">
                  <span className="block h-2 w-2 shrink-0 rounded-full bg-ink-faint" aria-hidden="true" />
                  <span className="leading-none tabular-nums">{score.almost}</span>
                </span>
                <span className="inline-flex h-full items-center gap-1 px-2 leading-none text-ink-muted sm:gap-1.5 sm:px-2.5">
                  <span className="block h-2 w-2 shrink-0 rounded-full border-[1.5px] border-ink-strong" aria-hidden="true" />
                  <span className="leading-none tabular-nums">{score.incorrect}</span>
                </span>
              </div>
              <InfoHint
                heading={t.tooltips.drillScoreHeading}
                content={t.tooltips.drillScoreBody}
                ariaLabel={t.a11y.moreInfoAria(t.tooltips.drillScoreHeading)}
                preferredSide="bottom"
              />
            </div>

            <span className="font-mono text-[11px] font-semibold tabular-nums text-ink sm:text-xs">
              {currentIndex + 1} / {items.length}
            </span>

            <button
              type="button"
              onClick={handleReset}
              className="studio-btn-secondary px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider"
            >
              {t.practice.finishButton}
            </button>
          </div>
        </div>

        {/* Continuous Vice progress bar */}
        <div
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={items.length}
          aria-valuenow={currentIndex + (evaluation ? 1 : 0)}
          className="h-1 w-full bg-surface-soft"
        >
          <div className="h-full vice-gradient-flow transition-all duration-300" style={{ width: `${progressPercent}%` }} />
        </div>

        {/* Anchored Lucia + Source Prompt */}
        {currentItem && (
          <div className="relative z-10 flex flex-col items-center gap-4 px-4 py-4 sm:flex-row sm:items-center sm:px-6 sm:py-5">
            <div className="shrink-0">
              <MascotAvatar state={mascotState} audioLevel={audioLevel} compact />
            </div>

            <div className="min-w-0 flex-1 text-center sm:text-left">
              <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-subtle">
                {t.practice.promptEyebrow}
              </div>
              <p className="mt-1.5 font-display text-xl font-bold leading-snug tracking-tight text-ink sm:text-2xl">
                {currentItem.polishPrompt}
              </p>

              {currentItem.grammarHintPl && (
                <div className="mt-3 flex flex-col items-center sm:items-start">
                  <StudioTooltip
                    heading={t.tooltips.drillHintHeading}
                    content={t.tooltips.drillHintBody}
                    preferredSide="bottom"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setShowHint((prev) => !prev);
                        nudge.resetTimer();
                      }}
                      aria-expanded={showHint}
                      className={`studio-btn-secondary inline-flex max-w-full flex-col items-center overflow-hidden rounded-2xl text-center transition-all duration-700 sm:flex-row sm:rounded-full sm:text-left ${
                      showHint
                        ? 'border-ink-strong! bg-white! shadow-[0_6px_18px_-12px_rgba(236,72,153,0.35)]'
                        : 'bg-canvas!'
                    }`}
                  >
                    <span className="inline-flex shrink-0 items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-ink-strong">
                      <Lightbulb
                        aria-hidden="true"
                        className={`h-3.5 w-3.5 transition-colors ${showHint ? 'text-vice-pink' : 'text-vice-orange'}`}
                      />
                      <span>{t.practice.hintToggle}</span>
                      <ChevronRight
                        aria-hidden="true"
                        className={`h-3.5 w-3.5 text-ink-subtle transition-transform duration-700 ${
                          showHint ? 'rotate-90 text-ink sm:rotate-180' : ''
                        }`}
                      />
                    </span>

                    <span
                      className={`grid w-full transition-[grid-template-rows,grid-template-columns,opacity] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] sm:w-auto ${
                        showHint
                          ? 'grid-rows-[1fr] opacity-100 sm:grid-rows-none sm:grid-cols-[1fr]'
                          : 'grid-rows-[0fr] opacity-0 sm:grid-rows-none sm:grid-cols-[0fr]'
                      }`}
                    >
                      <span className="min-h-0 min-w-0 overflow-hidden">
                        <span className="inline-flex items-center justify-center border-t border-hairline px-3.5 py-1.5 font-mono text-xs text-ink sm:border-t-0 sm:border-l sm:pr-3.5 sm:pl-3 sm:whitespace-nowrap">
                          {currentItem.grammarHintPl}
                        </span>
                      </span>
                    </span>
                    </button>
                  </StudioTooltip>
                </div>
              )}

              <LuciaNudgeBubble message={nudge.nudgeMessage} centered />
            </div>
          </div>
        )}
      </header>

      {/* Open-canvas evaluation / feedback cards flowing naturally on the page */}
      <section className="min-h-[20vh] pt-1 pb-4 sm:min-h-[28vh] sm:pb-6">
        {!evaluation ? (
          <div className="studio-frame flex min-h-28 flex-col items-center justify-center p-4 text-center sm:min-h-40 sm:p-6">
            {evaluating ? (
              <div className="studio-enter flex flex-col items-center gap-2.5 text-xs text-ink-muted">
                <Loader2 className="h-6 w-6 animate-spin text-vice-pink" />
                <span className="font-mono uppercase tracking-[0.14em]">
                  <AnimatedEllipsisText text={t.practice.evaluating} />
                </span>
              </div>
            ) : (
              <div className="max-w-md space-y-1.5">
                <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-subtle">
                  {t.practice.waitingEyebrow}
                </div>
                <p className="hidden text-xs leading-relaxed text-ink-muted sm:block">{t.practice.waitingDesc}</p>
              </div>
            )}
          </div>
        ) : (
          <div className="studio-enter space-y-3.5 sm:space-y-4">
            {/* Verdict + Audio Controls (centered on mobile) */}
            <div className="studio-frame flex flex-col items-center justify-between gap-2.5 px-4 py-3.5 sm:flex-row sm:px-5">
              <div>
                {evaluation.verdict === 'perfect' && (
                  <span className="font-display text-lg font-bold vice-gradient-text">{t.practice.perfectLabel}</span>
                )}
                {evaluation.verdict === 'almost' && (
                  <span className="inline-flex rounded-full border border-vice-orange/35 bg-vice-orange/8 px-3 py-1 text-xs font-semibold text-vice-orange-deep">
                    {t.practice.almostLabel}
                  </span>
                )}
                {evaluation.verdict === 'incorrect' && (
                  <span className="inline-flex rounded-full border border-vice-pink/35 bg-vice-pink/8 px-3 py-1 text-xs font-semibold text-vice-pink-ink">
                    {t.practice.improveLabel}
                  </span>
                )}
              </div>

              <AudioPlayer
                audioBase64={evaluation.audioBase64 || undefined}
                spanishText={evaluation.optimalSpanish}
                isOwner={isOwner}
                onAudioLoaded={(loadedBase64) =>
                  setEvaluation((prev) => (prev ? { ...prev, audioBase64: loadedBase64 } : null))
                }
                onSpeakingChange={setIsSpeaking}
                onAudioLevelChange={setAudioLevel}
                onError={(msg) => onNotify(msg, 'error')}
              />
            </div>

            {/* Side-by-side comparison */}
            <div className="grid gap-3 sm:grid-cols-2 sm:gap-4">
              <div className="studio-frame studio-interactive-row p-4 text-center sm:p-5 sm:text-left">
                <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-subtle">
                  {t.practice.youSaid}
                </div>
                <p className="mt-1.5 text-sm font-medium text-ink-strong">
                  {evaluation.userTranscript || t.practice.noTranscript}
                </p>
              </div>

              <div className="studio-frame studio-interactive-row border-vice-violet/35 bg-vice-violet/4 p-4 text-center sm:p-5 sm:text-left">
                <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-vice-violet-deep">
                  {t.practice.optimalForm}
                </div>
                <p className="mt-1.5 text-sm font-semibold text-ink">{evaluation.optimalSpanish}</p>
              </div>
            </div>

            <div className="studio-frame px-4 py-3.5 text-center text-sm leading-relaxed text-ink-body sm:px-5 sm:text-left">
              {evaluation.feedbackPl}
            </div>

            <GrammarCard card={evaluation.grammarCard} />
          </div>
        )}
      </section>

      {/* Sticky floating bottom action console */}
      <footer className="studio-frame sticky bottom-3 z-20 px-3.5 py-3 sm:bottom-4 sm:px-6 sm:py-3.5">
        {!evaluation ? (
          <VoiceRecorder
            disabled={evaluating || (!isOwner && !sandboxAvailable)}
            isActive={isActive}
            isModalOpen={isModalOpen}
            nudge={nudge}
            onRecordingChange={setIsRecording}
            onAudioLevelChange={setAudioLevel}
            onAudioReady={(blob, mimeType) => void handleAudioReady(blob, mimeType)}
            onNotice={(msg) => onNotify(msg, 'warning')}
            onError={(msg) => onNotify(msg, 'error')}
          />
        ) : (
          <div className={`flex flex-wrap items-center gap-3 ${hasFinePointer ? 'justify-between' : 'justify-end'}`}>
            {hasFinePointer && (
              <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-ink-subtle">
                {t.practice.enterShortcutHint}
              </span>
            )}

            <button
              type="button"
              onClick={handleNextCard}
              className="studio-btn-primary inline-flex w-full items-center justify-center gap-2 px-6 py-2.5 text-sm sm:w-auto"
            >
              <span>{currentIndex + 1 >= items.length ? t.practice.seeSummary : t.practice.nextSentence}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        )}
      </footer>
    </div>
  );
}
