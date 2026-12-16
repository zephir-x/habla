import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  ChevronRight,
  Lightbulb,
  Loader2,
  RotateCcw,
  Shuffle,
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
import type { NotificationVariant } from '../components/NotificationDock';
import { StudioMetaBadge } from '../components/StudioMetaBadge';
import { TopicScopePreview } from '../components/TopicScopePreview';
import { TopicSelect } from '../components/TopicSelect';
import { VoiceRecorder } from '../components/VoiceRecorder';
import { useHasFinePointer } from '../hooks/useHasFinePointer';
import { useResponseNudge } from '../hooks/useResponseNudge';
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
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [audioLevel, setAudioLevel] = useState(0);
  const [nudgeCount, setNudgeCount] = useState(0);
  const hasFinePointer = useHasFinePointer();
  const { lang, t } = useI18n();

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
      soundEngine.playSfx('nudge');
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
        void audioPlayback.playBase64Mp3(result.audioBase64, {
          playbackRate: 1.0,
          onStart: () => setIsSpeaking(true),
          onLevel: (level) => setAudioLevel(level),
          onEnd: () => {
            setIsSpeaking(false);
            setAudioLevel(0);
          },
          onAutoplayBlocked: () => {
            setIsSpeaking(false);
            onNotify(t.practice.autoplayBlocked, 'warning');
          },
        });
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
      <div key="drill-setup" className="studio-blur-reveal space-y-6">
        {/* Open editorial header directly over static background pattern */}
        <header className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-[#6B7280]">
              {t.practice.eyebrow}
            </span>
            <StudioMetaBadge label={t.practice.badgeLabel} value={t.practice.badgeValue} />
          </div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#09090B] sm:text-3xl">
            {t.practice.title}
          </h1>
          <div className="h-[2px] w-16 rounded-full vice-gradient-flow" aria-hidden="true" />
        </header>

        {/* Top equal-height hero cards floating over open canvas with grainy Vice aurora mist */}
        <div className="grid gap-5 lg:grid-cols-12 lg:items-stretch">
          <div className="studio-frame relative flex min-w-0 flex-col justify-between gap-4 p-5 sm:p-6 lg:col-span-7">
            <LiquidInkBackdrop topAccent />

            <div className="relative z-10 space-y-4">
              <p className="text-sm leading-relaxed text-[#52525B]">{t.practice.intro}</p>

              <div className="space-y-2">
                <label
                  htmlFor="drill-topic-select"
                  className="block font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[#6B7280]"
                >
                  {t.practice.topicLabel}
                </label>

                <TopicSelect
                  id="drill-topic-select"
                  topics={topics}
                  value={selectedTopicId}
                  onChange={setSelectedTopicId}
                  disabled={starting}
                />
              </div>

              <TopicScopePreview topic={selectedTopic} emptyHint={t.practice.emptyScopeHint} />
            </div>

            <div className="relative z-10 flex flex-col items-center gap-3 border-t border-[#E4E4E7] pt-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-1 items-center justify-center">
                <span className="inline-flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-[0.15em] text-[#52525B]">
                  <span>{selectedTopic ? t.practice.levelLabel : t.practice.randomModeLabel}</span>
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
                  <Zap className="h-4 w-4" />
                )}
                <span>
                  <AnimatedEllipsisText text={starting ? t.practice.startingButton : t.practice.startButton} />
                </span>
              </button>
            </div>
          </div>

          <div className="studio-frame relative flex min-w-0 flex-col items-center justify-center p-6 text-center lg:col-span-5">
            <LiquidInkBackdrop topAccent />
            <div className="relative z-10 flex flex-col items-center">
              <MascotAvatar state={starting ? 'thinking' : 'idle'} />
              <div className="habla-wordmark mt-3 pr-1 text-2xl leading-none select-none">Lucia</div>
              <p className="mt-2 flex min-h-[38px] max-w-xs items-center justify-center text-xs leading-relaxed text-[#52525B]">
                <AnimatedEllipsisText
                  text={
                    starting
                      ? t.practice.luciaStarting
                      : hasFinePointer
                        ? t.practice.luciaDesktopHint
                        : t.practice.luciaTouchHint
                  }
                />
              </p>
            </div>
          </div>
        </div>

        {/* Balanced 3-column protocol cards floating on the open canvas */}
        <div className="grid gap-4 sm:grid-cols-3">
          {t.practice.steps.map((step) => (
            <div
              key={step.num}
              className="studio-frame studio-interactive-row relative flex flex-col justify-between p-5 sm:p-6"
            >
              <LiquidInkBackdrop subtle />
              <div className="relative z-10 flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-semibold tracking-[0.16em] vice-gradient-text">
                  {step.num}
                </span>
                <span className="h-px flex-1 bg-[#F4F4F5]" aria-hidden="true" />
              </div>
              <div className="relative z-10 mt-4">
                <div className="font-display text-base font-semibold text-[#09090B]">{step.title}</div>
                <p className="mt-1.5 text-xs leading-relaxed text-[#52525B]">{step.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (completed) {
    return (
      <div key="drill-summary" className="studio-blur-reveal space-y-6">
        <header className="space-y-2">
          <div className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-[#6B7280]">
            {t.practice.summaryEyebrow(activeTopicTitle)}
          </div>
          <h2 className="font-display text-2xl font-bold tracking-tight text-[#09090B] sm:text-3xl">
            {t.practice.summaryTitle}
          </h2>
          <div className="h-[2px] w-16 rounded-full vice-gradient-flow" aria-hidden="true" />
        </header>

        <div className="studio-frame relative flex flex-col items-center justify-center px-6 py-10 text-center sm:py-12">
          <LiquidInkBackdrop topAccent />

          <div className="relative z-10 flex w-full flex-col items-center">
            <div className="mb-5">
              <MascotAvatar state="happy" />
            </div>

            <div className="grid w-full max-w-xl grid-cols-3 gap-3">
              <div className="studio-interactive-row rounded-xl border border-[#09090B] bg-[#09090B] p-4 text-white">
                <div className="font-mono text-2xl font-bold vice-gradient-text">{score.perfect}</div>
                <div className="mt-0.5 font-mono text-[10px] uppercase tracking-wider text-zinc-300">
                  {t.practice.perfectLabel}
                </div>
              </div>
              <div className="studio-interactive-row rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] p-4">
                <div className="font-mono text-2xl font-bold text-[#09090B]">{score.almost}</div>
                <div className="mt-0.5 font-mono text-[10px] uppercase tracking-wider text-[#52525B]">
                  {t.practice.almostLabel}
                </div>
              </div>
              <div className="studio-interactive-row rounded-xl border border-[#E4E4E7] bg-white p-4">
                <div className="font-mono text-2xl font-bold text-[#52525B]">{score.incorrect}</div>
                <div className="mt-0.5 font-mono text-[10px] uppercase tracking-wider text-[#6B7280]">
                  {t.practice.improveLabel}
                </div>
              </div>
            </div>

            <div className="mt-4 flex w-full justify-center">
              <SessionPaceSummary nudgeCount={nudgeCount} timerEnabled={nudge.enabled} centered />
            </div>

            <div className="mt-7 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => void handleStart()}
                className="studio-btn-primary inline-flex items-center gap-2 px-5 py-2.5 text-sm"
              >
                <Zap className="h-4 w-4" />
                <span>{t.practice.newSeries}</span>
              </button>
              <button
                type="button"
                onClick={handleReset}
                className="studio-btn-secondary inline-flex items-center gap-2 px-4 py-2.5 text-sm"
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
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 border-b border-[#F4F4F5] px-4 py-2.5 sm:px-6">
          <div className="flex items-center gap-2 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#6B7280]">
            <span>{t.practice.activeEyebrow}</span>
            <span className="text-[#D4D4D8]">/</span>
            <span className="truncate text-[#09090B]">{activeTopicTitle}</span>
          </div>

          <div className="flex items-center gap-3">
            <div
              className="hidden h-7 items-center divide-x divide-[#E4E4E7] rounded-full border border-[#E4E4E7] bg-[#FAFAFA] font-mono text-[11px] leading-none sm:inline-flex"
              aria-label={t.practice.scoreAria(score.perfect, score.almost, score.incorrect)}
            >
              <span
                className="inline-flex h-full items-center gap-1.5 px-2.5 leading-none text-[#09090B]"
                title={t.practice.perfectLabel}
              >
                <span className="block h-2 w-2 shrink-0 rounded-full vice-gradient-bg" aria-hidden="true" />
                <strong className="leading-none font-semibold tabular-nums">{score.perfect}</strong>
              </span>
              <span
                className="inline-flex h-full items-center gap-1.5 px-2.5 leading-none text-[#52525B]"
                title={t.practice.almostLabel}
              >
                <span className="block h-2 w-2 shrink-0 rounded-full bg-[#71717A]" aria-hidden="true" />
                <span className="leading-none tabular-nums">{score.almost}</span>
              </span>
              <span
                className="inline-flex h-full items-center gap-1.5 px-2.5 leading-none text-[#52525B]"
                title={t.practice.improveLabel}
              >
                <span className="block h-2 w-2 shrink-0 rounded-full border-[1.5px] border-[#18181B]" aria-hidden="true" />
                <span className="leading-none tabular-nums">{score.incorrect}</span>
              </span>
            </div>

            <span className="font-mono text-xs font-semibold tabular-nums text-[#09090B]">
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
        <div className="h-1 w-full bg-[#F4F4F5]">
          <div className="h-full vice-gradient-flow transition-all duration-300" style={{ width: `${progressPercent}%` }} />
        </div>

        {/* Anchored Lucia + Source Prompt */}
        {currentItem && (
          <div className="relative z-10 flex flex-col items-center gap-4 px-4 py-4 sm:flex-row sm:items-center sm:px-6 sm:py-5">
            <div className="shrink-0">
              <MascotAvatar state={mascotState} audioLevel={audioLevel} compact />
            </div>

            <div className="min-w-0 flex-1 text-center sm:text-left">
              <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[#6B7280]">
                {t.practice.promptEyebrow}
              </div>
              <p className="mt-1.5 font-display text-xl font-bold leading-snug tracking-tight text-[#09090B] sm:text-2xl">
                {currentItem.polishPrompt}
              </p>

              {currentItem.grammarHintPl && (
                <div className="mt-3 flex justify-center sm:justify-start">
                  <button
                    type="button"
                    onClick={() => {
                      setShowHint((prev) => !prev);
                      nudge.resetTimer();
                    }}
                    aria-expanded={showHint}
                    className={`studio-btn-secondary inline-flex max-w-full items-center overflow-hidden rounded-full text-left transition-all duration-700 ${
                      showHint
                        ? '!border-[#18181B] !bg-white shadow-[0_6px_18px_-12px_rgba(236,72,153,0.35)]'
                        : '!bg-[#FAFAFA]'
                    }`}
                  >
                    <span className="inline-flex shrink-0 items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#18181B]">
                      <Lightbulb
                        className={`h-3.5 w-3.5 transition-colors ${showHint ? 'text-[#EC4899]' : 'text-[#FF7A18]'}`}
                      />
                      <span>{t.practice.hintToggle}</span>
                      <ChevronRight
                        className={`h-3.5 w-3.5 text-[#6B7280] transition-transform duration-700 ${
                          showHint ? 'rotate-180 text-[#09090B]' : ''
                        }`}
                      />
                    </span>

                    <span
                      className={`grid transition-[grid-template-columns,opacity] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                        showHint ? 'grid-cols-[1fr] opacity-100' : 'grid-cols-[0fr] opacity-0'
                      }`}
                    >
                      <span className="min-w-0 overflow-hidden">
                        <span className="inline-flex items-center border-l border-[#E4E4E7] py-1.5 pr-3.5 pl-3 font-mono text-xs text-[#09090B] whitespace-normal sm:whitespace-nowrap">
                          {currentItem.grammarHintPl}
                        </span>
                      </span>
                    </span>
                  </button>
                </div>
              )}

              <LuciaNudgeBubble message={nudge.nudgeMessage} centered />
            </div>
          </div>
        )}
      </header>

      {/* Open-canvas evaluation / feedback cards flowing naturally on the page */}
      <section className="min-h-[28vh] pt-1 pb-6">
        {!evaluation ? (
          <div className="studio-frame flex min-h-[160px] flex-col items-center justify-center p-6 text-center">
            {evaluating ? (
              <div className="studio-enter flex flex-col items-center gap-2.5 text-xs text-[#52525B]">
                <Loader2 className="h-6 w-6 animate-spin text-[#EC4899]" />
                <span className="font-mono uppercase tracking-[0.14em]">
                  <AnimatedEllipsisText text={t.practice.evaluating} />
                </span>
              </div>
            ) : (
              <div className="max-w-md space-y-1.5">
                <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[#6B7280]">
                  {t.practice.waitingEyebrow}
                </div>
                <p className="text-xs leading-relaxed text-[#52525B]">{t.practice.waitingDesc}</p>
              </div>
            )}
          </div>
        ) : (
          <div className="studio-enter space-y-4">
            {/* Verdict + Audio Controls */}
            <div className="studio-frame flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
              <div>
                {evaluation.verdict === 'perfect' && (
                  <span className="font-display text-lg font-bold vice-gradient-text">{t.practice.perfectLabel}</span>
                )}
                {evaluation.verdict === 'almost' && (
                  <span className="inline-flex rounded-full border border-[#FF7A18]/35 bg-[#FF7A18]/[0.08] px-3 py-1 text-xs font-semibold text-[#C2410C]">
                    {t.practice.almostLabel}
                  </span>
                )}
                {evaluation.verdict === 'incorrect' && (
                  <span className="inline-flex rounded-full border border-[#EC4899]/35 bg-[#EC4899]/[0.08] px-3 py-1 text-xs font-semibold text-[#9D174D]">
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
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="studio-frame studio-interactive-row p-4 sm:p-5">
                <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#6B7280]">
                  {t.practice.youSaid}
                </div>
                <p className="mt-1.5 text-sm font-medium text-[#18181B]">
                  {evaluation.userTranscript || t.practice.noTranscript}
                </p>
              </div>

              <div className="studio-frame studio-interactive-row border-[#8B5CF6]/35 bg-[#8B5CF6]/[0.04] p-4 sm:p-5">
                <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#6D28D9]">
                  {t.practice.optimalForm}
                </div>
                <p className="mt-1.5 text-sm font-semibold text-[#09090B]">{evaluation.optimalSpanish}</p>
              </div>
            </div>

            <div className="studio-frame px-5 py-3.5 text-sm leading-relaxed text-[#27272A]">
              {evaluation.feedbackPl}
            </div>

            <GrammarCard card={evaluation.grammarCard} />
          </div>
        )}
      </section>

      {/* Sticky floating bottom action console */}
      <footer className="studio-frame sticky bottom-4 z-20 px-4 py-3 sm:px-6 sm:py-3.5">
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
              <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#6B7280]">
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
