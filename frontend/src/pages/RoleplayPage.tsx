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
import { AudioPlayer } from '../components/AudioPlayer';
import { CollapsibleSection } from '../components/CollapsibleSection';
import { MascotAvatar } from '../components/MascotAvatar';
import { MissionCard } from '../components/MissionCard';
import type { NotificationVariant } from '../components/NotificationDock';
import { TopicScopePreview } from '../components/TopicScopePreview';
import { TopicSelect } from '../components/TopicSelect';
import { VoiceRecorder } from '../components/VoiceRecorder';
import { useHasFinePointer } from '../hooks/useHasFinePointer';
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

const CATEGORY_LABELS: Record<string, string> = {
  article: 'Rodzajnik',
  conjugation: 'Odmiana',
  preposition: 'Przyimek',
  accent: 'Akcent',
  vocabulary: 'Słownictwo',
  word_order: 'Szyk zdania',
};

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

// Full-width viewport-locked Roleplay studio with pinned mission/mascot header and scrollable audio-first chat.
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

  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const wrapUpNotifiedRef = useRef(false);
  const hasFinePointer = useHasFinePointer();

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

  const mascotState: MascotState = isRecording
    ? 'listening'
    : starting || sendingTurn || finishing
      ? 'thinking'
      : isSpeaking
        ? 'speaking'
        : celebrating
          ? 'happy'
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
        onNotify('Przeglądarka zablokowała autoodtwarzanie. Kliknij „Odtwórz” przy wiadomości Elviry.', 'warning');
      },
    });
  };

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
    setSummary(null);
    setCelebrating(false);
    wrapUpNotifiedRef.current = false;

    try {
      const topicId = selectedTopicId === 'random' ? null : Number(selectedTopicId);
      const response = await api.startRoleplay({ topicId });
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
      await onRefreshAuth();
    } catch (err) {
      onNotify(getFriendlyErrorMessage(err), 'error');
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

      const userBubble: ChatMessageItem = {
        id: crypto.randomUUID(),
        role: 'User',
        transcript: response.userTranscript || '(Nie rozpoznano wypowiedzi)',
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
        onNotify('Cele misji zostały zrealizowane — możesz zakończyć rozmowę i sprawdzić raport błędów.', 'success');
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
      await onRefreshAuth();
    } catch (err) {
      onNotify(getFriendlyErrorMessage(err), 'error');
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
      onNotify(getFriendlyErrorMessage(err), 'error');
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
      <div
        key="roleplay-setup"
        className="studio-frame studio-blur-reveal vice-hairline-top flex h-full min-h-0 w-full flex-col overflow-hidden"
      >
        {/* Pinned studio setup header */}
        <header className="shrink-0 border-b border-[#E4E4E7] bg-white px-5 py-4 sm:px-7 sm:py-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-[#6B7280]">
              ROLEPLAY SYTUACYJNY
            </span>
            <span className="rounded-full border border-[#E4E4E7] bg-[#FAFAFA] px-2.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wider text-[#52525B]">
              DOSTĘPNYCH TEMATÓW: {topics.length}
            </span>
          </div>
          <h1 className="mt-1.5 font-display text-2xl font-bold tracking-tight text-[#09090B] sm:text-3xl">
            Rozmowa sytuacyjna po hiszpańsku
          </h1>
        </header>

        {/* Scrollable symmetrical studio launchpad */}
        <div className="studio-scroll flex-1 min-h-0 overflow-y-auto p-5 sm:p-7">
          <div className="flex min-h-full flex-col gap-5">
            {/* Balanced top hero band + substantial bottom 3-card protocol strip */}
            <div className="grid flex-[1.35] gap-5 lg:grid-cols-12 lg:items-stretch">
              {/* Left control deck */}
              <div className="flex min-w-0 flex-col justify-between gap-4 rounded-2xl border border-[#E4E4E7] bg-[#FAFAFA] p-5 sm:p-6 lg:col-span-7">
                <div className="space-y-4">
                  <p className="text-sm leading-relaxed text-[#52525B]">
                    Rozmawiaj na żywo głosem w realistycznych sytuacjach na poziomie A1–A2. Elvira trzyma się ściśle
                    Twojego zakresu gramatyki i cicho zapisuje błędy do raportu końcowego, nie przerywając płynności
                    dialogu.
                  </p>

                  <div className="space-y-2">
                    <label
                      htmlFor="roleplay-topic-select"
                      className="block font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[#6B7280]"
                    >
                      WYBIERZ TEMAT SCENARIUSZA
                    </label>

                    <TopicSelect
                      id="roleplay-topic-select"
                      topics={topics}
                      value={selectedTopicId}
                      onChange={setSelectedTopicId}
                      disabled={starting}
                    />
                  </div>

                  <TopicScopePreview
                    topic={selectedTopic}
                    emptyHint="Tryb losowy dobiera scenariusz z całego dostępnego materiału oraz aktywnych słabych punktów."
                  />
                </div>

                <div className="flex items-center justify-between gap-3 border-t border-[#E4E4E7] pt-4">
                  <span className="hidden font-mono text-[10px] uppercase tracking-[0.14em] text-[#6B7280] sm:inline">
                    {selectedTopic ? `POZIOM ${selectedTopic.level}` : 'TRYB LOSOWY A1–A2'}
                  </span>

                  <button
                    type="button"
                    onClick={() => void handleStart()}
                    disabled={starting || (!isOwner && !sandboxAvailable)}
                    className="studio-btn-primary inline-flex w-full items-center justify-center gap-2 px-6 py-2.5 text-sm sm:w-auto"
                  >
                    {starting ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : selectedTopicId === 'random' ? (
                      <Shuffle className="h-4 w-4" />
                    ) : (
                      <MessageSquare className="h-4 w-4" />
                    )}
                    <span>{starting ? 'Przygotowuję...' : 'Rozpocznij rozmowę'}</span>
                  </button>
                </div>
              </div>

              {/* Right equal-height Elvira visual stage */}
              <div className="relative flex min-w-0 flex-col items-center justify-center overflow-hidden rounded-2xl border border-[#E4E4E7] bg-[#FAFAFA] p-6 text-center lg:col-span-5">
                <div
                  className="studio-ambient-orb pointer-events-none absolute top-1/2 left-1/2 h-56 w-56 -translate-x-1/2 -translate-y-1/2 rounded-full"
                  aria-hidden="true"
                />
                <div className="relative z-10 flex flex-col items-center">
                  <MascotAvatar state={starting ? 'thinking' : 'idle'} />
                  <div className="habla-wordmark mt-3 pr-1 text-2xl leading-none select-none">Elvira</div>
                  <p className="mt-2 max-w-xs text-xs leading-relaxed text-[#52525B]">
                    {starting
                      ? 'Układam realistyczny scenariusz i cele misji...'
                      : hasFinePointer
                        ? 'Gotowa na rozmowę. Po starcie kliknij mikrofon lub przytrzymaj spację.'
                        : 'Gotowa na rozmowę. Po starcie dotknij przycisk mikrofonu, aby mówić.'}
                  </p>
                </div>
              </div>
            </div>

            {/* Substantial balanced 3-column protocol strip */}
            <div className="grid flex-[0.75] gap-4 sm:grid-cols-3">
              {[
                {
                  num: '01',
                  title: 'Audio-First',
                  desc: 'Odpowiedzi Elviry są domyślnie rozmyte — trenujesz słuch i naturalną reakcję bez podpierania się tekstem.',
                },
                {
                  num: '02',
                  title: '3 Cele Misji',
                  desc: 'Każda scena stawia przed Tobą trzy konkretne zadania, które odhaczają się na żywo w miarę rozmowy.',
                },
                {
                  num: '03',
                  title: 'Cichy Audyt',
                  desc: 'Błędy są wyłapywane dyskretnie w tle i trafiają do przejrzystej tabeli korekt po zakończeniu sesji.',
                },
              ].map((step) => (
                <div
                  key={step.num}
                  className="studio-interactive-row flex flex-col justify-between rounded-2xl border border-[#E4E4E7] bg-white p-5 sm:p-6"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold tracking-[0.16em] vice-gradient-text">
                      {step.num}
                    </span>
                    <span className="h-px flex-1 bg-[#F4F4F5]" aria-hidden="true" />
                  </div>
                  <div className="mt-3">
                    <div className="font-display text-base font-semibold text-[#09090B]">{step.title}</div>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#52525B]">{step.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      key="roleplay-active"
      className="studio-frame studio-blur-reveal vice-hairline-top flex h-full min-h-0 w-full flex-col overflow-hidden"
    >
      {/* Pinned top Roleplay studio stage (mascot, status, scenario, actions, 3 goals) */}
      <MissionCard
        scenario={scenario}
        topicTitle={activeTopicTitle}
        completedGoalIndexes={completedGoals}
        mascotState={mascotState}
        audioLevel={audioLevel}
        hasSummary={Boolean(summary)}
        finishing={finishing}
        sendingTurn={sendingTurn}
        onReset={handleReset}
        onFinish={() => void handleFinish()}
      />

      {/* Independently scrollable conversation feed & optional end-of-session audit report */}
      <section className="studio-scroll flex-1 min-h-0 overflow-y-auto bg-[#FAFAFA]/60 px-4 py-4 sm:px-6 sm:py-5">
        <div className="space-y-4">
          {messages.map((message) => {
            if (message.role === 'User') {
              return (
                <div key={message.id} className="studio-enter flex justify-end">
                  <div className="max-w-[85%] rounded-2xl rounded-tr-sm bg-[#09090B] px-4 py-3 text-sm text-white shadow-sm sm:max-w-[75%]">
                    <div className="mb-1 font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-400">
                      TWOJA WYPOWIEDŹ
                    </div>
                    <p className="leading-relaxed">{message.transcript}</p>
                  </div>
                </div>
              );
            }

            return (
              <div key={message.id} className="studio-enter flex justify-start">
                <div className="studio-interactive-row max-w-[92%] space-y-2.5 rounded-2xl rounded-tl-sm border border-[#E4E4E7] bg-white px-4 py-3.5 sm:max-w-[80%]">
                  <div className="flex items-center gap-2">
                    <span className="h-1.5 w-1.5 rounded-full vice-gradient-bg" />
                    <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#6B7280]">
                      ELVIRA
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
                      onClick={() => toggleRevealMessage(message.id)}
                      className="studio-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
                    >
                      {message.revealed ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                      <span>{message.revealed ? 'Ukryj tekst' : 'Pokaż tekst'}</span>
                    </button>

                    {message.translationPl && (
                      <button
                        type="button"
                        onClick={() => toggleTranslationMessage(message.id)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs ${
                          message.showTranslation ? 'studio-btn-primary' : 'studio-btn-secondary'
                        }`}
                      >
                        <Languages className="h-3.5 w-3.5" />
                        <span>{message.showTranslation ? 'Ukryj tłum.' : 'Tłumacz'}</span>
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
                <span>Przetwarzam Twoją wypowiedź...</span>
              </div>
            </div>
          )}

          {summary && (
            <div className="studio-enter mt-6 space-y-5 rounded-2xl border border-[#E4E4E7] bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#6B7280]">
                    RAPORT PO SESJI · CELE {summary.completedGoalsCount}/{summary.totalGoalsCount}
                  </div>
                  <h3 className="mt-0.5 font-display text-lg font-bold text-[#09090B]">
                    {summary.totalGoalsCount > 0 && summary.completedGoalsCount < summary.totalGoalsCount ? (
                      `Misja nieukończona (${summary.completedGoalsCount}/${summary.totalGoalsCount} celów)`
                    ) : summary.totalMistakes === 0 ? (
                      <span className="vice-gradient-text">Świetnie — misja ukończona bezbłędnie</span>
                    ) : (
                      `Misja ukończona · uwagi językowe (${summary.totalMistakes})`
                    )}
                  </h3>
                </div>

                <button
                  type="button"
                  onClick={handleReset}
                  className="studio-btn-primary inline-flex items-center gap-2 px-4 py-2 text-xs"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Nowy scenariusz</span>
                </button>
              </div>

              {/* Goal completion audit */}
              {summary.goals.length > 0 && (
                <div className="space-y-2.5">
                  {summary.completedGoalsCount < summary.totalGoalsCount && (
                    <div className="flex items-start gap-2.5 rounded-xl border border-[#FF7A18]/35 bg-[#FF7A18]/[0.07] px-3.5 py-2.5 text-xs text-[#9A3412]">
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#FF7A18]" />
                      <span>
                        Zakończono rozmowę przed realizacją{' '}
                        <strong>{summary.totalGoalsCount - summary.completedGoalsCount}</strong>{' '}
                        {summary.totalGoalsCount - summary.completedGoalsCount === 1 ? 'celu' : 'celów'} misji.
                        Spróbuj w kolejnej sesji doprowadzić dialog do końca.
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
                            {goal.completed ? 'ZREALIZOWANO' : 'NIEZREALIZOWANO'}
                          </div>
                          <div className="mt-0.5">{goal.goalPl}</div>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {summary.auditNotes.length > 0 ? (
                <div className="overflow-x-auto rounded-xl border border-[#E4E4E7]">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#E4E4E7] bg-[#FAFAFA] font-mono text-[10px] uppercase tracking-wider text-[#6B7280]">
                      <tr>
                        <th className="px-3.5 py-2.5">Kategoria</th>
                        <th className="px-3.5 py-2.5">Powiedziałeś</th>
                        <th className="px-3.5 py-2.5">Poprawnie</th>
                        <th className="px-3.5 py-2.5">Zasada</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E4E4E7] bg-white">
                      {summary.auditNotes.map((note, idx) => (
                        <tr key={idx}>
                          <td className="whitespace-nowrap px-3.5 py-3 font-mono text-[11px] text-[#6B7280]">
                            {CATEGORY_LABELS[note.category ?? ''] ?? note.category ?? 'Ogólne'}
                          </td>
                          <td className="px-3.5 py-3 text-[#BE185D] line-through decoration-[#EC4899]/50">
                            {note.userMistake || '—'}
                          </td>
                          <td className="px-3.5 py-3 font-medium text-[#6D28D9]">{note.correctForm || '—'}</td>
                          <td className="px-3.5 py-3 text-[#52525B]">{note.shortRulePl || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : summary.completedGoalsCount >= summary.totalGoalsCount ? (
                <div className="flex items-center gap-2 rounded-xl border border-[#8B5CF6]/30 bg-[#8B5CF6]/[0.06] px-4 py-3 text-sm text-[#09090B]">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-[#8B5CF6]" />
                  <span>Wszystkie Twoje wypowiedzi w tej rozmowie były poprawne gramatycznie i naturalne.</span>
                </div>
              ) : (
                <div className="rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] px-4 py-3 text-xs text-[#52525B]">
                  Nie zarejestrowano błędów językowych w dotychczasowych wypowiedziach.
                </div>
              )}
            </div>
          )}

          <div ref={chatEndRef} />
        </div>
      </section>

      {/* Pinned bottom Voice Console (only while conversation is active) */}
      {!summary && (
        <footer className="shrink-0 border-t border-[#E4E4E7] bg-white px-4 py-3 sm:px-6 sm:py-3.5">
          <VoiceRecorder
            disabled={sendingTurn || finishing || (!isOwner && !sandboxAvailable)}
            isActive={isActive}
            isModalOpen={isModalOpen}
            onRecordingChange={setIsRecording}
            onAudioLevelChange={setAudioLevel}
            onAudioReady={(blob, mimeType) => void handleAudioReady(blob, mimeType)}
            onError={(msg) => onNotify(msg, 'error')}
          />
        </footer>
      )}
    </div>
  );
}
