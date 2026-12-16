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
import { AudioPlayer } from '../components/AudioPlayer';
import { GrammarCard } from '../components/GrammarCard';
import { MascotAvatar } from '../components/MascotAvatar';
import type { NotificationVariant } from '../components/NotificationDock';
import { TopicSelect } from '../components/TopicSelect';
import { VoiceRecorder } from '../components/VoiceRecorder';
import { useHasFinePointer } from '../hooks/useHasFinePointer';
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

// Full-width viewport-locked Voice Drill studio with pinned prompt/mascot header and scrollable evaluation pane.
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
  const hasFinePointer = useHasFinePointer();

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
    }
  }, [isActive]);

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

    const nextIsCompleted = currentIndex + 1 >= items.length;
    const nextIndex = nextIsCompleted ? currentIndex : currentIndex + 1;

    if (nextIsCompleted) {
      setCompleted(true);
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
      onNotify('Dzienny limit trybu Demo został wyczerpany. Wróć po północy UTC lub odblokuj Tryb Właściciela.', 'warning');
      return;
    }

    audioPlayback.unlock();
    setStarting(true);
    setEvaluation(null);
    setCompleted(false);
    setShowHint(false);
    const freshScore: ScoreTracker = { perfect: 0, almost: 0, incorrect: 0 };
    setScore(freshScore);
    saveDrillSession(null);

    try {
      const topicId = selectedTopicId === 'random' ? null : Number(selectedTopicId);
      const response = await api.startDrill({ topicId });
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

      await onRefreshAuth();
    } catch (err) {
      onNotify(getFriendlyErrorMessage(err), 'error');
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

      if (currentItem.targetWeakSpotId !== null && currentItem.targetWeakSpotId !== undefined) {
        formData.append('targetWeakSpotId', String(currentItem.targetWeakSpotId));
      }

      if (isOwner && sessionId) {
        formData.append('sessionId', sessionId);
        formData.append('isLastItem', String(currentIndex + 1 >= items.length));
      }

      const result = await api.evaluateDrill(formData);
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
          onNotify('Przeglądarka zablokowała autoodtwarzanie. Kliknij „Odtwórz”, aby odsłuchać poprawną wymowę.', 'warning');
        },
      });

      await onRefreshAuth();
    } catch (err) {
      onNotify(getFriendlyErrorMessage(err), 'error');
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
    saveDrillSession(null);
  };

  if (items.length === 0) {
    return (
      <div className="studio-frame studio-enter vice-hairline-top flex h-full min-h-0 w-full flex-col overflow-hidden">
        {/* Pinned studio setup header */}
        <header className="shrink-0 border-b border-[#E4E4E7] bg-white px-5 py-4 sm:px-7 sm:py-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-[#6B7280]">
              TRYB 02 / VOICE DRILL
            </span>
            <span className="rounded-full border border-[#E4E4E7] bg-[#FAFAFA] px-2.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wider text-[#52525B]">
              SERIE 8–10 ZDAŃ
            </span>
          </div>
          <h1 className="mt-1.5 font-display text-2xl font-bold tracking-tight text-[#09090B] sm:text-3xl">
            Szybki trening tłumaczeń głosowych
          </h1>
        </header>

        {/* Scrollable symmetrical studio launchpad */}
        <div className="studio-scroll flex-1 min-h-0 overflow-y-auto p-5 sm:p-7">
          <div className="flex min-h-full flex-col justify-between gap-6">
            {/* Top balanced hero band: equal-height control deck + Elvira stage */}
            <div className="grid gap-5 lg:grid-cols-12 lg:items-stretch">
              <div className="flex min-w-0 flex-col justify-between gap-5 rounded-2xl border border-[#E4E4E7] bg-[#FAFAFA] p-5 sm:p-6 lg:col-span-7">
                <div className="space-y-4">
                  <p className="text-sm leading-relaxed text-[#52525B]">
                    Przetłumacz serię 8–10 polskich zdań na głos po hiszpańsku. Po każdej próbie otrzymasz natychmiastową
                    ocenę, wzorcową wymowę lektora oraz zwięzłą kartę mikro-teorii.
                  </p>

                  <div className="space-y-2">
                    <label
                      htmlFor="drill-topic-select"
                      className="block font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[#6B7280]"
                    >
                      WYBIERZ TEMAT SERII
                    </label>

                    <TopicSelect
                      id="drill-topic-select"
                      topics={topics}
                      value={selectedTopicId}
                      onChange={setSelectedTopicId}
                      disabled={starting}
                    />
                  </div>

                  {selectedTopic ? (
                    <div className="space-y-2 rounded-xl border border-[#E4E4E7] bg-white px-3.5 py-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-wider text-[#6B7280]">
                        <span>PODGLĄD ZAKRESU</span>
                        <span>
                          {selectedTopic.grammarFocus.length} GRAMATYKA · {selectedTopic.vocabulary.length} ZWROTÓW
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {selectedTopic.grammarFocus.slice(0, 5).map((item, idx) => (
                          <span
                            key={idx}
                            className="rounded-md border border-[#E4E4E7] bg-[#FAFAFA] px-2 py-0.5 text-[11px] font-medium text-[#18181B]"
                          >
                            {item}
                          </span>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-xl border border-dashed border-[#D4D4D8] bg-white/70 px-3.5 py-2.5 text-xs text-[#52525B]">
                      Tryb losowy dobiera 8–10 zdań z Twoich tematów i automatycznie wplata aktywne słabe punkty.
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between gap-3 border-t border-[#E4E4E7] pt-4">
                  <span className="hidden font-mono text-[10px] uppercase tracking-[0.14em] text-[#6B7280] sm:inline">
                    {selectedTopic ? `POZIOM ${selectedTopic.level}` : 'TRYB LOSOWY A1–A2'}
                  </span>

                  <button
                    type="button"
                    onClick={() => void handleStart()}
                    disabled={starting || (!isOwner && !sandboxAvailable)}
                    className="studio-droplet-btn inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#09090B] px-6 py-2.5 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-45 sm:w-auto"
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

              <div className="relative flex min-w-0 flex-col items-center justify-center overflow-hidden rounded-2xl border border-[#E4E4E7] bg-[#FAFAFA] p-6 text-center lg:col-span-5">
                <div
                  className="studio-ambient-orb pointer-events-none absolute top-1/2 left-1/2 h-56 w-56 -translate-x-1/2 -translate-y-1/2 rounded-full"
                  aria-hidden="true"
                />
                <div className="relative z-10 flex flex-col items-center">
                  <MascotAvatar state={starting ? 'thinking' : 'idle'} />
                  <div className="mt-4 font-display text-base font-semibold text-[#09090B]">Elvira</div>
                  <p className="mt-1.5 max-w-xs text-xs leading-relaxed text-[#52525B]">
                    {starting
                      ? 'Przygotowuję paczkę zdań i aktywne słabe punkty...'
                      : hasFinePointer
                        ? 'Po każdej ocenie wciśnij Enter, aby błyskawicznie przejść do kolejnego zdania.'
                        : 'Dotknij mikrofon, przetłumacz zdanie na głos i odsłuchaj wzorcową wymowę.'}
                  </p>
                </div>
              </div>
            </div>

            {/* Bottom symmetrical full-width 3-column protocol strip */}
            <div className="grid gap-3 sm:grid-cols-3">
              {[
                {
                  num: '01',
                  title: 'Natychmiastowa Ocena',
                  desc: 'Werdykt Świetnie, Prawie lub Do poprawy zaraz po Twojej wypowiedzi.',
                },
                {
                  num: '02',
                  title: 'Wzorcowe Audio',
                  desc: 'Odsłuch naturalny i zwolniony (0.8x) wyłącznie dla poprawnej formy.',
                },
                {
                  num: '03',
                  title: 'Karta Mikro-Teorii',
                  desc: 'Krótka polska reguła gramatyczna dokładnie pod bieżące zdanie.',
                },
              ].map((step) => (
                <div
                  key={step.num}
                  className="studio-interactive-row flex flex-col justify-between rounded-xl border border-[#E4E4E7] bg-white p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-display text-sm font-semibold text-[#09090B]">{step.title}</div>
                    <span className="font-mono text-[10px] font-semibold tracking-[0.14em] vice-gradient-text">
                      {step.num}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#52525B]">{step.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (completed) {
    return (
      <div className="studio-frame studio-enter vice-hairline-top flex h-full min-h-0 w-full flex-col overflow-hidden">
        <header className="shrink-0 border-b border-[#E4E4E7] bg-white px-5 py-4 sm:px-7">
          <div className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-[#6B7280]">
            SERIA UKOŃCZONA / {activeTopicTitle}
          </div>
          <h2 className="mt-1 font-display text-2xl font-bold text-[#09090B]">Podsumowanie treningu</h2>
        </header>

        <div className="studio-scroll flex flex-1 min-h-0 flex-col items-center justify-center overflow-y-auto p-6 text-center">
          <div className="relative mb-5">
            <div
              className="studio-ambient-orb pointer-events-none absolute top-1/2 left-1/2 h-44 w-44 -translate-x-1/2 -translate-y-1/2 rounded-full"
              aria-hidden="true"
            />
            <div className="relative z-10">
              <MascotAvatar state="happy" />
            </div>
          </div>

          <div className="grid w-full max-w-xl grid-cols-3 gap-3">
            <div className="studio-interactive-row rounded-xl border border-[#09090B] bg-[#09090B] p-4 text-white">
              <div className="font-mono text-2xl font-bold vice-gradient-text">{score.perfect}</div>
              <div className="mt-0.5 font-mono text-[10px] uppercase tracking-wider text-zinc-300">Świetnie</div>
            </div>
            <div className="studio-interactive-row rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] p-4">
              <div className="font-mono text-2xl font-bold text-[#09090B]">{score.almost}</div>
              <div className="mt-0.5 font-mono text-[10px] uppercase tracking-wider text-[#52525B]">Prawie</div>
            </div>
            <div className="studio-interactive-row rounded-xl border border-[#E4E4E7] bg-white p-4">
              <div className="font-mono text-2xl font-bold text-[#52525B]">{score.incorrect}</div>
              <div className="mt-0.5 font-mono text-[10px] uppercase tracking-wider text-[#6B7280]">Do poprawy</div>
            </div>
          </div>

          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => void handleStart()}
              className="studio-droplet-btn inline-flex items-center gap-2 rounded-xl bg-[#09090B] px-5 py-2.5 text-sm font-medium text-white"
            >
              <Zap className="h-4 w-4" />
              <span>Nowa seria</span>
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="studio-ghost-btn inline-flex items-center gap-2 rounded-xl border border-[#E4E4E7] bg-white px-4 py-2.5 text-sm font-medium text-[#52525B] hover:text-[#09090B]"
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
    <div className="studio-frame studio-enter vice-hairline-top flex h-full min-h-0 w-full flex-col overflow-hidden">
      {/* Pinned top Drill studio stage: telemetry, progress bar, animated mascot, and Polish prompt */}
      <header className="relative shrink-0 overflow-hidden border-b border-[#E4E4E7] bg-white">
        <div
          className="studio-ambient-orb pointer-events-none absolute -top-12 -left-10 h-44 w-44 rounded-full"
          aria-hidden="true"
        />

        {/* Telemetry bar */}
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 border-b border-[#F4F4F5] px-4 py-2.5 sm:px-6">
          <div className="flex items-center gap-2 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#6B7280]">
            <span>VOICE DRILL</span>
            <span className="text-[#D4D4D8]">/</span>
            <span className="truncate text-[#09090B]">{activeTopicTitle}</span>
          </div>

          <div className="flex items-center gap-3">
            <div
              className="hidden items-center divide-x divide-[#E4E4E7] rounded-full border border-[#E4E4E7] bg-[#FAFAFA] py-0.5 font-mono text-[10px] sm:inline-flex"
              aria-label={`Wynik: Świetnie ${score.perfect}, Prawie ${score.almost}, Do poprawy ${score.incorrect}`}
            >
              <span className="inline-flex items-center gap-1.5 px-2.5 text-[#09090B]" title="Świetnie">
                <span className="h-1.5 w-1.5 rounded-full vice-gradient-bg" aria-hidden="true" />
                <strong className="font-semibold">{score.perfect}</strong>
              </span>
              <span className="inline-flex items-center gap-1.5 px-2.5 text-[#52525B]" title="Prawie">
                <span className="h-1.5 w-1.5 rounded-full bg-[#71717A]" aria-hidden="true" />
                <span>{score.almost}</span>
              </span>
              <span className="inline-flex items-center gap-1.5 px-2.5 text-[#52525B]" title="Do poprawy">
                <span className="h-1.5 w-1.5 rounded-full border border-[#18181B]" aria-hidden="true" />
                <span>{score.incorrect}</span>
              </span>
            </div>

            <span className="font-mono text-xs font-semibold text-[#09090B]">
              {currentIndex + 1} / {items.length}
            </span>

            <button
              type="button"
              onClick={handleReset}
              className="studio-ghost-btn rounded-lg border border-[#E4E4E7] bg-white px-2.5 py-1 font-mono text-[10px] font-medium uppercase tracking-wider text-[#52525B] hover:text-[#09090B]"
            >
              Zakończ
            </button>
          </div>
        </div>

        {/* Continuous Vice progress bar */}
        <div className="h-1 w-full bg-[#F4F4F5]">
          <div className="h-full vice-gradient-flow transition-all duration-300" style={{ width: `${progressPercent}%` }} />
        </div>

        {/* Anchored Mascot + Polish Prompt */}
        {currentItem && (
          <div className="relative z-10 flex flex-col items-center gap-4 px-4 py-4 sm:flex-row sm:items-center sm:px-6 sm:py-5">
            <div className="shrink-0">
              <MascotAvatar state={mascotState} audioLevel={audioLevel} compact />
            </div>

            <div className="min-w-0 flex-1 text-center sm:text-left">
              <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[#6B7280]">
                PRZETŁUMACZ NA GŁOS PO HISZPAŃSKU
              </div>
              <p className="mt-1.5 font-display text-xl font-bold leading-snug tracking-tight text-[#09090B] sm:text-2xl">
                {currentItem.polishPrompt}
              </p>

              {currentItem.grammarHintPl && (
                <div className="mt-3 flex justify-center sm:justify-start">
                  <button
                    type="button"
                    onClick={() => setShowHint((prev) => !prev)}
                    aria-expanded={showHint}
                    className={`studio-ghost-btn inline-flex max-w-full items-center overflow-hidden rounded-full border text-left transition-all duration-300 ${
                      showHint
                        ? 'border-[#18181B] bg-white shadow-[0_6px_18px_-12px_rgba(236,72,153,0.35)]'
                        : 'border-[#E4E4E7] bg-[#FAFAFA]'
                    }`}
                  >
                    <span className="inline-flex shrink-0 items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#18181B]">
                      <Lightbulb
                        className={`h-3.5 w-3.5 transition-colors ${showHint ? 'text-[#EC4899]' : 'text-[#FF7A18]'}`}
                      />
                      <span>Podpowiedź</span>
                      <ChevronRight
                        className={`h-3.5 w-3.5 text-[#6B7280] transition-transform duration-300 ${
                          showHint ? 'rotate-180 text-[#09090B]' : ''
                        }`}
                      />
                    </span>

                    <span
                      className={`grid transition-[grid-template-columns,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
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
            </div>
          </div>
        )}
      </header>

      {/* Independently scrollable evaluation / feedback stage */}
      <section className="studio-scroll flex-1 min-h-0 overflow-y-auto bg-[#FAFAFA]/60 px-4 py-4 sm:px-6 sm:py-5">
        {!evaluation ? (
          <div className="flex h-full min-h-[140px] flex-col items-center justify-center text-center">
            {evaluating ? (
              <div className="studio-enter flex flex-col items-center gap-2.5 text-xs text-[#52525B]">
                <Loader2 className="h-6 w-6 animate-spin text-[#EC4899]" />
                <span className="font-mono uppercase tracking-[0.14em]">Oceniam Twoją wypowiedź...</span>
              </div>
            ) : (
              <div className="max-w-md space-y-1.5">
                <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[#6B7280]">
                  OCZEKIWANIE NA ODPOWIEDŹ GŁOSOWĄ
                </div>
                <p className="text-xs leading-relaxed text-[#52525B]">
                  Wypowiedz tłumaczenie na głos, korzystając z konsoli poniżej. Po nagraniu pojawi się pełne porównanie
                  oraz karta mikro-teorii.
                </p>
              </div>
            )}
          </div>
        ) : (
          <div className="studio-enter space-y-4">
            {/* Verdict + Audio Controls */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E4E4E7] bg-white px-4 py-3">
              <div>
                {evaluation.verdict === 'perfect' && (
                  <span className="font-display text-lg font-bold vice-gradient-text">Świetnie</span>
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
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="studio-interactive-row rounded-xl border border-[#E4E4E7] bg-white p-4">
                <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#6B7280]">
                  POWIEDZIAŁEŚ
                </div>
                <p className="mt-1.5 text-sm font-medium text-[#18181B]">
                  {evaluation.userTranscript || 'Brak rozpoznanej wypowiedzi'}
                </p>
              </div>

              <div className="studio-interactive-row rounded-xl border border-emerald-200 bg-emerald-50/60 p-4">
                <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-emerald-700">
                  OPTYMALNA FORMA
                </div>
                <p className="mt-1.5 text-sm font-semibold text-emerald-950">{evaluation.optimalSpanish}</p>
              </div>
            </div>

            <div className="rounded-xl border border-[#E4E4E7] bg-white px-4 py-3 text-sm leading-relaxed text-[#27272A]">
              {evaluation.feedbackPl}
            </div>

            <GrammarCard card={evaluation.grammarCard} />
          </div>
        )}
      </section>

      {/* Pinned bottom action console */}
      <footer className="shrink-0 border-t border-[#E4E4E7] bg-white px-4 py-3 sm:px-6 sm:py-3.5">
        {!evaluation ? (
          <VoiceRecorder
            disabled={evaluating || (!isOwner && !sandboxAvailable)}
            isActive={isActive}
            isModalOpen={isModalOpen}
            onRecordingChange={setIsRecording}
            onAudioLevelChange={setAudioLevel}
            onAudioReady={(blob, mimeType) => void handleAudioReady(blob, mimeType)}
            onError={(msg) => onNotify(msg, 'error')}
          />
        ) : (
          <div className={`flex flex-wrap items-center gap-3 ${hasFinePointer ? 'justify-between' : 'justify-end'}`}>
            {hasFinePointer && (
              <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#6B7280]">
                SKRÓT: ENTER ABY PRZEJŚĆ DALEJ
              </span>
            )}

            <button
              type="button"
              onClick={handleNextCard}
              className="studio-droplet-btn inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#09090B] px-6 py-2.5 text-sm font-medium text-white sm:w-auto"
            >
              <span>{currentIndex + 1 >= items.length ? 'Zobacz podsumowanie' : 'Następne zdanie'}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        )}
      </footer>
    </div>
  );
}
