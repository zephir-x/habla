import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Lightbulb,
  Loader2,
  RotateCcw,
  Shuffle,
  Zap,
} from 'lucide-react';
import { audioPlayback } from '../api/audioPlayback';
import { api, getFriendlyErrorMessage } from '../api/client';
import { AudioPlayer } from '../components/AudioPlayer';
import { GrammarCard } from '../components/GrammarCard';
import { MascotAvatar } from '../components/MascotAvatar';
import { VoiceRecorder } from '../components/VoiceRecorder';
import type {
  DrillEvaluateResponse,
  DrillItemDto,
  MascotState,
  TopicDto,
  VoiceOption,
} from '../types/api';

interface DrillPageProps {
  topics: TopicDto[];
  voice: VoiceOption;
  isOwner: boolean;
  sandboxAvailable: boolean;
  isModalOpen: boolean;
  onRefreshAuth: () => Promise<void>;
}

interface ScoreTracker {
  perfect: number;
  almost: number;
  incorrect: number;
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

// Focused Voice Drill flashcard flow with instant spoken evaluation, optimalSpanish audio, and GrammarCard.
export function DrillPage({
  topics,
  voice,
  isOwner,
  sandboxAvailable,
  isModalOpen,
  onRefreshAuth,
}: DrillPageProps) {
  const [selectedTopicId, setSelectedTopicId] = useState<string>('random');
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
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      audioPlayback.stop();
    };
  }, []);

  const currentItem = items[currentIndex] ?? null;

  const handleNextCard = useCallback(() => {
    audioPlayback.stop();
    setEvaluation(null);
    setShowHint(false);
    setError(null);

    if (currentIndex + 1 >= items.length) {
      setCompleted(true);
    } else {
      setCurrentIndex((prev) => prev + 1);
    }
  }, [currentIndex, items.length]);

  // Enter shortcut advances immediately after evaluation reveal.
  useEffect(() => {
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
  }, [completed, evaluation, handleNextCard, isModalOpen]);

  const mascotState: MascotState = isRecording
    ? 'listening'
    : starting || evaluating
      ? 'thinking'
      : isSpeaking
        ? 'speaking'
        : evaluation?.verdict === 'perfect' || completed
          ? 'happy'
          : 'idle';

  const handleStart = async () => {
    if (starting) {
      return;
    }
    if (!isOwner && !sandboxAvailable) {
      setError('Dzienny limit trybu Demo został wyczerpany. Wróć po północy UTC lub odblokuj Tryb Właściciela.');
      return;
    }

    audioPlayback.unlock();
    setStarting(true);
    setError(null);
    setEvaluation(null);
    setCompleted(false);
    setShowHint(false);
    setScore({ perfect: 0, almost: 0, incorrect: 0 });

    try {
      const topicId = selectedTopicId === 'random' ? null : Number(selectedTopicId);
      const response = await api.startDrill({ topicId });
      setActiveTopicTitle(response.topicTitle);
      setItems(response.items);
      setCurrentIndex(0);
      await onRefreshAuth();
    } catch (err) {
      setError(getFriendlyErrorMessage(err));
    } finally {
      setStarting(false);
    }
  };

  const handleAudioReady = async (blob: Blob, mimeType: string) => {
    if (!currentItem) {
      return;
    }

    setEvaluating(true);
    setError(null);

    try {
      const formData = new FormData();
      const extension = mimeType.includes('mp4') ? 'm4a' : mimeType.includes('ogg') ? 'ogg' : 'webm';
      formData.append('audio', blob, `drill.${extension}`);
      formData.append('mimeType', mimeType);
      formData.append('polishPrompt', currentItem.polishPrompt);
      formData.append('referenceSpanish', currentItem.referenceSpanish);
      formData.append('voice', voice);

      if (currentItem.targetWeakSpotId !== null && currentItem.targetWeakSpotId !== undefined) {
        formData.append('targetWeakSpotId', String(currentItem.targetWeakSpotId));
      }

      const result = await api.evaluateDrill(formData);
      setEvaluation(result);
      setScore((prev) => ({
        ...prev,
        [result.verdict]: prev[result.verdict] + 1,
      }));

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
          setError('Przeglądarka zablokowała autoodtwarzanie. Kliknij „Odtwórz”, aby odsłuchać poprawną wymowę.');
        },
      });

      await onRefreshAuth();
    } catch (err) {
      setError(getFriendlyErrorMessage(err));
    } finally {
      setEvaluating(false);
    }
  };

  const handleReset = () => {
    audioPlayback.stop();
    setItems([]);
    setCurrentIndex(0);
    setEvaluation(null);
    setCompleted(false);
    setShowHint(false);
    setError(null);
  };

  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white p-6 shadow-sm vice-hairline-top sm:p-8">
          <div className="mb-2 font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-[#6B7280]">
            TRYB 02 / VOICE DRILL
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#09090B]">
            Szybki trening tłumaczeń głosowych
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[#52525B]">
            Przetłumacz serię 8–10 polskich zdań na głos po hiszpańsku. Po każdej próbie otrzymasz natychmiastową
            ocenę, wzorcową wymowę lektora oraz zwięzłą kartę mikro-teorii.
          </p>

          <div className="mt-6 space-y-3">
            <label
              htmlFor="drill-topic-select"
              className="block font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-[#6B7280]"
            >
              WYBIERZ TEMAT SERII
            </label>
            <div className="flex flex-col gap-3 sm:flex-row">
              <select
                id="drill-topic-select"
                value={selectedTopicId}
                onChange={(event) => setSelectedTopicId(event.target.value)}
                className="flex-1 rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] px-3.5 py-2.5 text-sm text-[#09090B] outline-none transition-colors focus:border-[#18181B] focus:bg-white"
              >
                <option value="random">Losuj temat</option>
                {topics.map((topic) => (
                  <option key={topic.id} value={String(topic.id)}>
                    [{topic.level}] {topic.title}
                    {topic.isDemoSeed ? ' (Demo)' : ''}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => void handleStart()}
                disabled={starting || (!isOwner && !sandboxAvailable)}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#09090B] px-5 py-2.5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-[#18181B] disabled:cursor-not-allowed disabled:opacity-45"
              >
                {starting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : selectedTopicId === 'random' ? (
                  <Shuffle className="h-4 w-4" />
                ) : (
                  <Zap className="h-4 w-4" />
                )}
                <span>{starting ? 'Generuję serię...' : 'Rozpocznij trening'}</span>
              </button>
            </div>
          </div>

          {error && (
            <div className="mt-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}
        </div>
      </div>
    );
  }

  if (completed) {
    return (
      <div className="mx-auto max-w-xl">
        <div className="overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white p-6 text-center shadow-sm vice-hairline-top sm:p-8">
          <div className="mb-4 flex justify-center">
            <MascotAvatar state="happy" size="lg" />
          </div>

          <div className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-[#6B7280]">
            SERIA UKOŃCZONA / {activeTopicTitle}
          </div>
          <h2 className="mt-1.5 text-2xl font-semibold text-[#09090B]">Podsumowanie treningu</h2>

          <div className="mt-6 grid grid-cols-3 gap-3">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5">
              <div className="font-mono text-2xl font-semibold text-emerald-700">{score.perfect}</div>
              <div className="mt-0.5 font-mono text-[10px] uppercase tracking-wider text-emerald-800">Świetnie</div>
            </div>
            <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5">
              <div className="font-mono text-2xl font-semibold text-amber-700">{score.almost}</div>
              <div className="mt-0.5 font-mono text-[10px] uppercase tracking-wider text-amber-800">Prawie</div>
            </div>
            <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-3.5">
              <div className="font-mono text-2xl font-semibold text-rose-700">{score.incorrect}</div>
              <div className="mt-0.5 font-mono text-[10px] uppercase tracking-wider text-rose-800">Do poprawy</div>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap justify-center gap-2.5">
            <button
              type="button"
              onClick={() => void handleStart()}
              className="inline-flex items-center gap-2 rounded-xl bg-[#09090B] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#18181B]"
            >
              <Zap className="h-4 w-4" />
              <span>Nowa seria</span>
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-2 rounded-xl border border-[#E5E7EB] bg-white px-4 py-2.5 text-sm font-medium text-[#52525B] hover:bg-[#FAFAFA]"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Zmień temat</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const progressPercent = ((currentIndex + (evaluation ? 1 : 0)) / items.length) * 100;

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      {/* Progress bar header */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-[#6B7280]">
            {activeTopicTitle}
          </span>
          <div className="flex items-center gap-3">
            <span className="font-mono text-xs font-semibold text-[#09090B]">
              {currentIndex + 1} / {items.length}
            </span>
            <button
              type="button"
              onClick={handleReset}
              className="font-mono text-[11px] uppercase tracking-wider text-[#6B7280] hover:text-[#09090B]"
            >
              Zakończ
            </button>
          </div>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#E5E7EB]">
          <div className="h-full vice-gradient-bg transition-all duration-300" style={{ width: `${progressPercent}%` }} />
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Main focused flashcard */}
      {currentItem && (
        <section className="overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white p-6 shadow-sm vice-hairline-top sm:p-8">
          <div className="mb-5 flex justify-center">
            <MascotAvatar state={mascotState} audioLevel={audioLevel} size="md" />
          </div>

          <div className="text-center">
            <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[#6B7280]">
              PRZETŁUMACZ NA GŁOS PO HISZPAŃSKU
            </div>
            <p className="mt-3 text-xl font-semibold leading-snug tracking-tight text-[#09090B] sm:text-2xl">
              {currentItem.polishPrompt}
            </p>

            {/* Collapsible grammar hint pill */}
            {currentItem.grammarHintPl && (
              <div className="mt-4 flex flex-col items-center">
                <button
                  type="button"
                  onClick={() => setShowHint((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E7EB] bg-[#FAFAFA] px-3 py-1 text-xs font-medium text-[#52525B] transition-colors hover:border-[#D4D4D8] hover:text-[#09090B]"
                >
                  <Lightbulb className="h-3.5 w-3.5 text-[#FF7A18]" />
                  <span>Podpowiedź gramatyczna</span>
                  {showHint ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                </button>
                {showHint && (
                  <span className="mt-2 rounded-lg border border-[#E5E7EB] bg-[#FAFAFA] px-3 py-1.5 font-mono text-xs text-[#18181B]">
                    {currentItem.grammarHintPl}
                  </span>
                )}
              </div>
            )}
          </div>

          {!evaluation ? (
            <div className="mt-8 border-t border-[#E5E7EB] pt-6">
              {evaluating ? (
                <div className="flex flex-col items-center gap-2 py-4 text-xs text-[#6B7280]">
                  <Loader2 className="h-5 w-5 animate-spin text-[#EC4899]" />
                  <span className="font-mono uppercase tracking-wider">Oceniam Twoją wypowiedź...</span>
                </div>
              ) : (
                <VoiceRecorder
                  disabled={evaluating || (!isOwner && !sandboxAvailable)}
                  isModalOpen={isModalOpen}
                  onRecordingChange={setIsRecording}
                  onAudioLevelChange={setAudioLevel}
                  onAudioReady={(blob, mimeType) => void handleAudioReady(blob, mimeType)}
                  onError={setError}
                />
              )}
            </div>
          ) : (
            <div className="mt-7 space-y-5 border-t border-[#E5E7EB] pt-6">
              {/* Verdict header + audio controls */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  {evaluation.verdict === 'perfect' && (
                    <span className="text-lg font-semibold vice-gradient-text">Świetnie</span>
                  )}
                  {evaluation.verdict === 'almost' && (
                    <span className="inline-flex rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800">
                      Prawie
                    </span>
                  )}
                  {evaluation.verdict === 'incorrect' && (
                    <span className="inline-flex rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-800">
                      Do poprawy
                    </span>
                  )}
                </div>

                <AudioPlayer
                  audioBase64={evaluation.audioBase64}
                  spanishText={evaluation.optimalSpanish}
                  voice={voice}
                  isOwner={isOwner}
                  onSpeakingChange={setIsSpeaking}
                  onAudioLevelChange={setAudioLevel}
                  onError={setError}
                />
              </div>

              {/* Side-by-side comparison */}
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] p-3.5">
                  <div className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-[#6B7280]">
                    POWIEDZIAŁEŚ
                  </div>
                  <p className="mt-1.5 text-sm font-medium text-[#18181B]">
                    {evaluation.userTranscript || 'Brak rozpoznanej wypowiedzi'}
                  </p>
                </div>

                <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5">
                  <div className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-emerald-700">
                    OPTYMALNA FORMA
                  </div>
                  <p className="mt-1.5 text-sm font-semibold text-emerald-950">{evaluation.optimalSpanish}</p>
                </div>
              </div>

              <p className="text-sm leading-relaxed text-[#3F3F46]">{evaluation.feedbackPl}</p>

              <GrammarCard card={evaluation.grammarCard} />

              <div className="flex items-center justify-between pt-1">
                <span className="font-mono text-[11px] uppercase tracking-wider text-[#6B7280]">
                  SKRÓT: ENTER ABY PRZEJŚĆ DALEJ
                </span>

                <button
                  type="button"
                  onClick={handleNextCard}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#09090B] px-5 py-2.5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-[#18181B]"
                >
                  <span>{currentIndex + 1 >= items.length ? 'Zobacz podsumowanie' : 'Następne zdanie'}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
