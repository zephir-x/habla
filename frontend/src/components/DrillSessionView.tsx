import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, ChevronRight, Flag, Lightbulb, Loader2, RotateCcw, Zap } from 'lucide-react';
import { audioPlayback } from '../api/audioPlayback';
import { api, getFriendlyErrorMessage } from '../api/client';
import { soundEngine } from '../api/soundEngine';
import { saveStoredDrillSession, type DrillScoreTracker, type DrillSessionSeed } from '../api/studioStorage';
import { useHasFinePointer } from '../hooks/useHasFinePointer';
import { useResponseNudge } from '../hooks/useResponseNudge';
import { useVoiceSessionAudio } from '../hooks/useVoiceSessionAudio';
import { useI18n } from '../i18n/I18nContext';
import type { DrillEvaluateResponse, MascotState } from '../types/api';
import { AnimatedEllipsisText } from './AnimatedEllipsisText';
import { AudioPlayer } from './AudioPlayer';
import { GrammarCard } from './GrammarCard';
import { LuciaNudgeBubble, SessionPaceSummary } from './LuciaNudgeBubble';
import { MascotAvatar } from './MascotAvatar';
import type { NotificationVariant } from './NotificationDock';
import { InfoHint } from './StudioTooltip';
import { VoiceRecorder } from './VoiceRecorder';

interface DrillSessionViewProps {
  seed: DrillSessionSeed;
  isActive: boolean;
  isOwner: boolean;
  sandboxAvailable: boolean;
  isModalOpen: boolean;
  restarting: boolean;
  onRefreshAuth: () => Promise<void>;
  onNotify: (message: string, variant?: NotificationVariant) => void;
  onRestart: () => void;
  onExit: () => void;
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  return target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable;
}

// High-contrast dark obsidian 10-sentence Voice Drill stage (edge-to-edge on mobile, floating max-w-6xl canvas on desktop).
export function DrillSessionView({
  seed,
  isActive,
  isOwner,
  sandboxAvailable,
  isModalOpen,
  restarting,
  onRefreshAuth,
  onNotify,
  onRestart,
  onExit,
}: DrillSessionViewProps) {
  const { lang, t } = useI18n();
  const hasFinePointer = useHasFinePointer();
  const [currentIndex, setCurrentIndex] = useState(seed.currentIndex);
  const [showHint, setShowHint] = useState(false);
  const [evaluation, setEvaluation] = useState<DrillEvaluateResponse | null>(seed.evaluation);
  const [score, setScore] = useState<DrillScoreTracker>(seed.score);
  const [completed, setCompleted] = useState(seed.completed);
  const [evaluating, setEvaluating] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [nudgeCount, setNudgeCount] = useState(0);
  const replyTimerRef = useRef<number | null>(null);

  const handleAutoplayBlocked = useCallback(() => {
    onNotify(t.practice.autoplayBlocked, 'warning');
  }, [onNotify, t.practice.autoplayBlocked]);

  const { isSpeaking, setIsSpeaking, audioLevel, setAudioLevel, playAutoReply } = useVoiceSessionAudio({
    isActive,
    isRecording,
    onAutoplayBlocked: handleAutoplayBlocked,
  });

  useEffect(() => {
    return () => {
      if (replyTimerRef.current !== null) {
        window.clearTimeout(replyTimerRef.current);
      }
    };
  }, []);

  const currentItem = seed.items[currentIndex] ?? null;

  const handleNextCard = useCallback(() => {
    audioPlayback.stop();
    setEvaluation(null);
    setShowHint(false);

    const nextIsCompleted = currentIndex + 1 >= seed.items.length;
    const nextIndex = nextIsCompleted ? currentIndex : currentIndex + 1;

    if (nextIsCompleted) {
      setCompleted(true);
      const accuracy = seed.items.length > 0 ? score.perfect / seed.items.length : 0;
      void soundEngine.playSfx(accuracy >= 0.65 ? 'finish-happy' : 'finish-neutral');
    } else {
      setCurrentIndex(nextIndex);
    }

    saveStoredDrillSession({
      ...seed,
      currentIndex: nextIndex,
      evaluation: null,
      score,
      completed: nextIsCompleted,
    });
  }, [currentIndex, score, seed]);

  // Enter shortcut advances immediately after evaluation reveal (strictly gated by isActive).
  useEffect(() => {
    if (!isActive) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Enter' || !evaluation || completed || isModalOpen || isEditableElement(event.target)) {
        return;
      }
      event.preventDefault();
      handleNextCard();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [completed, evaluation, handleNextCard, isActive, isModalOpen]);

  const canRecordPrompt =
    !completed &&
    !evaluation &&
    !evaluating &&
    !isRecording &&
    !isSpeaking &&
    isActive &&
    !isModalOpen &&
    (isOwner || sandboxAvailable);

  const nudge = useResponseNudge({
    armed: canRecordPrompt,
    resetKey: `${seed.topicTitle}-${currentIndex}`,
    quotes: t.nudge.quotes,
    onNudge: () => {
      setNudgeCount((prev) => prev + 1);
      void soundEngine.playSfx('nudge');
    },
  });

  const mascotState: MascotState = isRecording
    ? 'listening'
    : evaluating
      ? 'thinking'
      : isSpeaking
        ? 'speaking'
        : evaluation?.verdict === 'perfect' || completed
          ? 'happy'
          : nudge.isWaiting
            ? 'waiting'
            : 'idle';

  const handleAudioReady = async (blob: Blob, mimeType: string) => {
    if (!currentItem) {
      return;
    }
    setEvaluating(true);
    try {
      const formData = new FormData();
      const ext = mimeType.includes('mp4') ? 'm4a' : mimeType.includes('ogg') ? 'ogg' : 'webm';
      formData.append('audio', blob, `drill.${ext}`);
      formData.append('mimeType', mimeType);
      formData.append('polishPrompt', currentItem.polishPrompt);
      formData.append('referenceSpanish', currentItem.referenceSpanish);
      formData.append('uiLang', isOwner ? 'pl' : lang);

      if (currentItem.targetWeakSpotId !== null && currentItem.targetWeakSpotId !== undefined) {
        formData.append('targetWeakSpotId', String(currentItem.targetWeakSpotId));
      }
      if (isOwner && seed.sessionId) {
        formData.append('sessionId', seed.sessionId);
        formData.append('isLastItem', String(currentIndex + 1 >= seed.items.length));
      }

      const result = await api.evaluateDrill(formData);
      if (result.verdict === 'no_speech' || !result.userTranscript.trim()) {
        onNotify(result.feedbackPl || t.practice.noSpeechNotice, 'warning');
        void onRefreshAuth();
        return;
      }

      const nextScore: DrillScoreTracker = { ...score, [result.verdict]: score[result.verdict] + 1 };
      setEvaluation(result);
      setScore(nextScore);
      saveStoredDrillSession({ ...seed, currentIndex, evaluation: result, score: nextScore, completed: false });

      const sfx =
        result.verdict === 'perfect' ? 'drill-perfect' : result.verdict === 'almost' ? 'drill-almost' : 'drill-incorrect';
      void soundEngine.playSfx(sfx);

      if (replyTimerRef.current !== null) {
        window.clearTimeout(replyTimerRef.current);
      }
      replyTimerRef.current = window.setTimeout(() => playAutoReply(result.audioBase64), 110);
      void onRefreshAuth();
    } catch (err) {
      onNotify(getFriendlyErrorMessage(err, lang), 'error');
    } finally {
      setEvaluating(false);
    }
  };

  const handleFinishEarly = () => {
    if (evaluating) {
      return;
    }
    if (replyTimerRef.current !== null) {
      window.clearTimeout(replyTimerRef.current);
      replyTimerRef.current = null;
    }
    audioPlayback.stop();
    setEvaluation(null);
    setShowHint(false);
    setCompleted(true);

    if (isOwner && seed.sessionId) {
      void api.finishDrill({ sessionId: seed.sessionId }).catch(() => {});
    }

    const answered = score.perfect + score.almost + score.incorrect;
    const accuracy = answered > 0 ? score.perfect / answered : 0;
    void soundEngine.playSfx(answered > 0 && accuracy >= 0.65 ? 'finish-happy' : 'finish-neutral');

    saveStoredDrillSession({
      ...seed,
      currentIndex,
      evaluation: null,
      score,
      completed: true,
    });
  };

  const handleExit = () => {
    audioPlayback.stop();
    if (isOwner && seed.sessionId && !completed) {
      void api.finishDrill({ sessionId: seed.sessionId }).catch(() => {});
    }
    saveStoredDrillSession(null);
    onExit();
  };

  const handleToggleHint = () => {
    setShowHint((prev) => !prev);
    nudge.resetTimer();
  };
  
  if (completed) {
    const answered = score.perfect + score.almost + score.incorrect;
    const isPartial = answered < seed.items.length;

    return (
      <div className="sm:px-6">
        <section
          data-surface="dark"
          className="home-dark-atmosphere studio-blur-reveal mx-auto flex min-h-[calc(100dvh-9.5rem)] w-full max-w-6xl flex-col items-center justify-center overflow-x-clip border-y border-white/10 px-5 py-12 text-center text-white sm:rounded-3xl sm:border sm:px-10 sm:py-16 sm:shadow-[0_32px_80px_-32px_rgba(0,0,0,0.8)]"
        >
          <MascotAvatar state={answered > 0 && score.perfect >= score.incorrect ? 'happy' : 'idle'} size="default" dark interactive />

          <span className="mt-6 font-mono text-[10px] font-semibold tracking-[0.18em] uppercase text-zinc-400">
            {isPartial
              ? t.practice.summaryPartialEyebrow(answered, seed.items.length, seed.topicTitle)
              : t.practice.summaryEyebrow(seed.topicTitle)}
          </span>
          <h1 className="mt-2 font-display text-2xl font-bold tracking-tight text-balance text-white sm:text-4xl">
            {t.practice.summaryTitle}
          </h1>

          <div className="mt-8 grid w-full max-w-lg grid-cols-3 divide-x divide-white/12 border-y border-white/12 py-5">
            <div>
              <div className="font-mono text-2xl font-bold tabular-nums vice-gradient-text-flow sm:text-3xl">
                {score.perfect}
              </div>
              <div className="mt-1 font-mono text-[9.5px] tracking-[0.14em] uppercase text-zinc-400">
                {t.practice.perfectLabel}
              </div>
            </div>
            <div>
              <div className="font-mono text-2xl font-bold tabular-nums text-white sm:text-3xl">{score.almost}</div>
              <div className="mt-1 font-mono text-[9.5px] tracking-[0.14em] uppercase text-zinc-400">
                {t.practice.almostLabel}
              </div>
            </div>
            <div>
              <div className="font-mono text-2xl font-bold tabular-nums text-zinc-400 sm:text-3xl">
                {score.incorrect}
              </div>
              <div className="mt-1 font-mono text-[9.5px] tracking-[0.14em] uppercase text-zinc-500">
                {t.practice.improveLabel}
              </div>
            </div>
          </div>

          <div className="mt-6 flex w-full justify-center">
            <SessionPaceSummary nudgeCount={nudgeCount} timerEnabled={nudge.enabled} centered dark />
          </div>

          <div className="mt-8 flex w-full max-w-sm flex-col gap-3 sm:max-w-none sm:flex-row sm:justify-center">
            <button
              type="button"
              onClick={onRestart}
              disabled={restarting}
              className="studio-btn-primary inline-flex w-full items-center justify-center gap-2 px-6 py-3 text-sm sm:w-auto"
            >
              {restarting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Zap className="h-4 w-4" />}
              <span>{t.practice.newSeries}</span>
            </button>
            <button
              type="button"
              onClick={handleExit}
              className="studio-btn-secondary inline-flex w-full items-center justify-center gap-2 px-5 py-3 text-sm sm:w-auto"
            >
              <RotateCcw className="h-4 w-4" />
              <span>{t.practice.changeTopic}</span>
            </button>
          </div>
        </section>
      </div>
    );
  }

  const progressPercent = ((currentIndex + (evaluation ? 1 : 0)) / seed.items.length) * 100;

  return (
    <div className="sm:px-6">
      <section
        data-surface="dark"
        className="home-dark-atmosphere studio-blur-reveal mx-auto flex min-h-[calc(100dvh-9.5rem)] w-full max-w-6xl flex-col justify-between overflow-x-clip border-y border-white/10 text-white sm:rounded-3xl sm:border sm:shadow-[0_32px_80px_-32px_rgba(0,0,0,0.8)]"
      >
        {/* Top telemetry strip + wall-to-wall Vice progress bar */}
        <div>
          <header className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-3 sm:flex-nowrap sm:px-8 sm:py-4">
            <div className="order-1 flex min-w-0 flex-1 items-center gap-2 font-mono text-[10px] font-semibold tracking-[0.16em] uppercase text-zinc-400 sm:flex-initial">
              <span className="hidden shrink-0 text-vice-orange sm:inline">{t.practice.activeEyebrow}</span>
              <span className="hidden shrink-0 text-white/20 sm:inline">/</span>
              <span className="truncate text-zinc-200">{seed.topicTitle}</span>
            </div>

            <div className="order-3 flex w-full items-center justify-between gap-3 sm:order-2 sm:ml-auto sm:w-auto sm:justify-end sm:gap-3.5">
              <div className="inline-flex shrink-0 items-center gap-1">
                <div
                  className="inline-flex items-center gap-2.5 font-mono text-[11px] leading-none"
                  aria-label={t.practice.scoreAria(score.perfect, score.almost, score.incorrect)}
                >
                  <span className="inline-flex items-center gap-1.5 text-white">
                    <span className="h-2 w-2 rounded-full vice-gradient-bg" aria-hidden="true" />
                    <strong className="font-semibold tabular-nums">{score.perfect}</strong>
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-zinc-300">
                    <span className="h-2 w-2 rounded-full bg-zinc-500" aria-hidden="true" />
                    <span className="tabular-nums">{score.almost}</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-zinc-400">
                    <span className="h-2 w-2 rounded-full border-[1.5px] border-zinc-400" aria-hidden="true" />
                    <span className="tabular-nums">{score.incorrect}</span>
                  </span>
                </div>
                <InfoHint
                  heading={t.tooltips.drillScoreHeading}
                  content={t.tooltips.drillScoreBody}
                  ariaLabel={t.a11y.moreInfoAria(t.tooltips.drillScoreHeading)}
                  preferredSide="bottom"
                />
              </div>

              <span className="shrink-0 font-mono text-[11px] font-semibold whitespace-nowrap tabular-nums text-zinc-300 sm:text-xs">
                {String(currentIndex + 1).padStart(2, '0')} / {seed.items.length}
              </span>
            </div>

            <div className="order-2 flex shrink-0 items-center gap-1.5 sm:order-3 sm:gap-2">
              <button
                type="button"
                onClick={handleExit}
                aria-label={t.practice.changeTopic}
                className="studio-btn-secondary inline-flex h-8 w-8 shrink-0 items-center justify-center gap-1.5 p-0 text-xs whitespace-nowrap md:w-auto md:px-3"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden md:inline">{t.practice.changeTopic}</span>
              </button>
              <button
                type="button"
                onClick={handleFinishEarly}
                disabled={evaluating}
                aria-label={t.practice.finishButton}
                className="studio-btn-primary inline-flex h-8 shrink-0 items-center justify-center gap-1.5 px-3 py-0 text-[11px] whitespace-nowrap sm:px-3.5 sm:text-xs"
              >
                <Flag className="h-3 w-3 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
                <span className="sm:hidden">{t.practice.finishButtonShort}</span>
                <span className="hidden sm:inline">{t.practice.finishButton}</span>
              </button>
            </div>
          </header>

          <div
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={seed.items.length}
            aria-valuenow={currentIndex + (evaluation ? 1 : 0)}
            className="h-0.75 w-full bg-white/10"
          >
            <div className="h-full vice-gradient-flow transition-all duration-300" style={{ width: `${progressPercent}%` }} />
          </div>
        </div>

        {/* Centered distraction-free prompt & evaluation stage */}
        <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center px-5 py-8 text-center sm:px-8 sm:py-10">
          <MascotAvatar state={mascotState} audioLevel={audioLevel} compact dark />

          {currentItem && (
            <div key={currentIndex} className="studio-enter mt-5 w-full min-w-0">
              <span className="font-mono text-[10px] font-semibold tracking-[0.18em] uppercase text-zinc-400">
                {t.practice.promptEyebrow}
              </span>
              <h1 className="mt-2 font-display text-2xl leading-tight font-bold tracking-tight text-balance text-white sm:text-4xl lg:text-[42px]">
                {currentItem.polishPrompt}
              </h1>

              {currentItem.grammarHintPl && !evaluation && (
                <div className="mt-4 flex w-full min-w-0 justify-center">
                  {/* Mobile (< sm): compact pill trigger + vertical reveal underneath (zero horizontal reflow or edge-to-edge stretch) */}
                  <div className="flex w-full flex-col items-center sm:hidden">
                    <button
                      type="button"
                      onClick={handleToggleHint}
                      aria-expanded={showHint}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium text-zinc-200 transition-colors duration-200 ${
                        showHint
                          ? 'border-white/30 bg-white/10 text-white shadow-[0_8px_22px_-12px_rgba(236,72,153,0.45)]'
                          : 'border-white/14 bg-white/4 hover:border-white/26'
                      }`}
                    >
                      <Lightbulb
                        aria-hidden="true"
                        className={`h-3.5 w-3.5 transition-colors ${showHint ? 'text-vice-pink' : 'text-vice-orange'}`}
                      />
                      <span>{t.practice.hintToggle}</span>
                      <ChevronRight
                        aria-hidden="true"
                        className={`h-3.5 w-3.5 text-zinc-400 transition-transform duration-300 ${
                          showHint ? 'rotate-90 text-white' : ''
                        }`}
                      />
                    </button>

                    <div
                      aria-hidden={!showHint}
                      className={`grid w-full max-w-sm transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                        showHint ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
                      }`}
                    >
                      <div className="overflow-hidden">
                        <div className="flex justify-center pt-2.5">
                        <span className="inline-block max-w-full rounded-2xl border border-white/16 bg-white/6 px-3.5 py-2 text-center font-mono text-[11px] leading-relaxed text-zinc-100 wrap-break-word">
                          {currentItem.grammarHintPl}
                        </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Desktop (>= sm): unified single-pill horizontal reveal */}
                  <button
                    type="button"
                    onClick={handleToggleHint}
                    aria-expanded={showHint}
                    className={`hidden max-w-full items-center overflow-hidden rounded-2xl border text-left transition-all duration-500 sm:inline-flex ${
                      showHint
                        ? 'border-white/30 bg-white/8 shadow-[0_10px_28px_-14px_rgba(236,72,153,0.45)]'
                        : 'border-white/14 bg-white/4 hover:border-white/26'
                    }`}
                  >
                  <span className="inline-flex shrink-0 items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-zinc-200">
                    <Lightbulb
                      aria-hidden="true"
                      className={`h-3.5 w-3.5 transition-colors ${showHint ? 'text-vice-pink' : 'text-vice-orange'}`}
                    />
                    <span>{t.practice.hintToggle}</span>
                    <ChevronRight
                      aria-hidden="true"
                      className={`h-3.5 w-3.5 text-zinc-400 transition-transform duration-500 ${
                        showHint ? 'rotate-180 text-white' : ''
                      }`}
                    />
                  </span>

                    <span
                      className={`grid min-w-0 transition-[grid-template-columns,opacity] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                        showHint ? 'grid-cols-[1fr] opacity-100' : 'grid-cols-[0fr] opacity-0'
                      }`}
                    >
                    <span className="min-w-0 overflow-hidden">
                      <span className="block border-l border-white/12 py-1.5 pr-4 pl-3 font-mono text-xs leading-snug whitespace-nowrap text-zinc-100">
                        {currentItem.grammarHintPl}
                      </span>
                    </span>
                  </span>
                  </button>
                </div>
              )}

              <LuciaNudgeBubble message={nudge.nudgeMessage} alwaysCentered reserveSpace={!evaluation} dark />
            </div>
          )}

          {/* Evaluation / loading area */}
          <div className="mt-6 w-full sm:mt-8">
            {!evaluation ? (
              evaluating ? (
                <div className="studio-enter flex flex-col items-center gap-2.5 py-4 text-xs text-zinc-400" role="status" aria-live="polite">
                  <Loader2 className="h-5 w-5 animate-spin text-vice-pink" />
                  <span className="font-mono tracking-[0.16em] uppercase">
                    <AnimatedEllipsisText text={t.practice.evaluating} />
                  </span>
                </div>
              ) : (
                <p className="font-mono text-[10px] font-medium tracking-[0.18em] uppercase text-zinc-500">
                  {t.practice.waitingEyebrow}
                </p>
              )
            ) : (
              <div className="studio-enter space-y-5 border-t border-white/12 pt-6 text-left">
                <div className="flex flex-col items-center justify-between gap-3 sm:flex-row">
                  <div>
                    {evaluation.verdict === 'perfect' && (
                      <span className="font-display text-xl font-bold vice-gradient-text-flow">
                        {t.practice.perfectLabel}
                      </span>
                    )}
                    {evaluation.verdict === 'almost' && (
                      <span className="inline-flex rounded-full border border-vice-orange/45 bg-vice-orange/15 px-3 py-1 font-mono text-xs font-semibold tracking-wide text-vice-orange">
                        {t.practice.almostLabel}
                      </span>
                    )}
                    {evaluation.verdict === 'incorrect' && (
                      <span className="inline-flex rounded-full border border-vice-pink/45 bg-vice-pink/15 px-3 py-1 font-mono text-xs font-semibold tracking-wide text-vice-pink">
                        {t.practice.improveLabel}
                      </span>
                    )}
                  </div>

                  <AudioPlayer
                    audioBase64={evaluation.audioBase64 || undefined}
                    spanishText={evaluation.optimalSpanish}
                    isOwner={isOwner}
                    onAudioLoaded={(audioBase64) =>
                      setEvaluation((prev) => (prev ? { ...prev, audioBase64 } : null))
                    }
                    onSpeakingChange={setIsSpeaking}
                    onAudioLevelChange={setAudioLevel}
                    onError={(msg) => onNotify(msg, 'error')}
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-2 sm:gap-6">
                  <div className="editorial-rail-dark py-0.5 text-center sm:text-left">
                    <div className="font-mono text-[9.5px] font-semibold tracking-[0.16em] uppercase text-zinc-400">
                      {t.practice.youSaid}
                    </div>
                    <p className="mt-1 text-sm font-medium text-zinc-200 sm:text-base">
                      {evaluation.userTranscript || t.practice.noTranscript}
                    </p>
                  </div>

                  <div className="border-l-2 border-vice-violet py-0.5 pl-4 text-center sm:text-left">
                    <div className="font-mono text-[9.5px] font-semibold tracking-[0.16em] uppercase text-vice-violet">
                      {t.practice.optimalForm}
                    </div>
                    <p className="mt-1 text-sm font-semibold text-white sm:text-base">{evaluation.optimalSpanish}</p>
                  </div>
                </div>

                <p className="text-center text-xs leading-relaxed text-zinc-300 sm:text-left sm:text-sm">
                  {evaluation.feedbackPl}
                </p>

                <GrammarCard card={evaluation.grammarCard} dark />
              </div>
            )}
          </div>
        </div>

        {/* Sticky dark obsidian bottom thumb-zone console */}
        <footer className="sticky bottom-0 z-20 border-t border-white/10 bg-ink/92 px-4 pt-3.5 pb-[calc(0.875rem+env(safe-area-inset-bottom))] backdrop-blur-sm sm:rounded-b-3xl sm:px-8 sm:py-4">
          {!evaluation ? (
            <VoiceRecorder
              disabled={evaluating || (!isOwner && !sandboxAvailable)}
              isActive={isActive}
              isModalOpen={isModalOpen}
              dark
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
                <span className="font-mono text-[10.5px] tracking-[0.14em] uppercase text-zinc-400">
                  {t.practice.enterShortcutHint}
                </span>
              )}
              <button
                type="button"
                onClick={handleNextCard}
                className="studio-btn-primary inline-flex w-full items-center justify-center gap-2 px-6 py-3 text-sm sm:w-auto sm:py-2.5"
              >
                <span>{currentIndex + 1 >= seed.items.length ? t.practice.seeSummary : t.practice.nextSentence}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          )}
        </footer>
      </section>
    </div>
  );
}
