import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Flag,
  Loader2,
  MessageSquare,
  RotateCcw,
  Shuffle,
} from 'lucide-react';
import { audioPlayback } from '../api/audioPlayback';
import { api, getFriendlyErrorMessage } from '../api/client';
import { AudioPlayer } from '../components/AudioPlayer';
import { MissionCard } from '../components/MissionCard';
import { VoiceRecorder } from '../components/VoiceRecorder';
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
}

interface ChatMessageItem {
  id: string;
  role: 'User' | 'Assistant';
  transcript: string;
  audioBase64?: string;
  revealed?: boolean;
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
        revealed: msg.revealed,
      })),
    };
    sessionStorage.setItem(SANDBOX_STORAGE_KEY, JSON.stringify(lightweight));
  } catch {
    // Ignore storage quota errors cleanly.
  }
}

// Roleplay Dual-Loop conversation screen with blurred audio-first assistant bubbles and silent audit report.
export function RoleplayPage({
  topics,
  isActive,
  isOwner,
  sandboxAvailable,
  isModalOpen,
  onRefreshAuth,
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
  const [shouldWrapUp, setShouldWrapUp] = useState(false);

  const [starting, setStarting] = useState(false);
  const [sendingTurn, setSendingTurn] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [celebrating, setCelebrating] = useState(false);
  const [audioLevel, setAudioLevel] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const chatEndRef = useRef<HTMLDivElement | null>(null);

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
    }
  }, [isActive]);

  useEffect(() => {
    return () => {
      audioPlayback.stop();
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
        setError('Przeglądarka zablokowała autoodtwarzanie. Kliknij „Odtwórz” przy wiadomości asystentki.');
      },
    });
  };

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
    setSummary(null);
    setShouldWrapUp(false);
    setCelebrating(false);

    try {
      const topicId = selectedTopicId === 'random' ? null : Number(selectedTopicId);
      const response = await api.startRoleplay({ topicId });
      const openingMessage: ChatMessageItem = {
        id: crypto.randomUUID(),
        role: 'Assistant',
        transcript: response.scenario.openingLineEs,
        audioBase64: response.audioBase64,
        revealed: false,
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
      setError(getFriendlyErrorMessage(err));
    } finally {
      setStarting(false);
    }
  };

  const handleAudioReady = async (blob: Blob, mimeType: string) => {
    if (!scenario || activeTopicId === null) {
      return;
    }

    setSendingTurn(true);
    setError(null);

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
        transcript: response.userTranscript,
      };
      const assistantBubble: ChatMessageItem = {
        id: crypto.randomUUID(),
        role: 'Assistant',
        transcript: response.assistantReplyEs,
        audioBase64: response.audioBase64,
        revealed: false,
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
      setShouldWrapUp(response.conversationShouldWrapUp || nextGoals.length >= scenario.goalsPl.length);

      if (response.newlyCompletedGoalIndexes.length > 0) {
        setCelebrating(true);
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
      setError(getFriendlyErrorMessage(err));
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
    setError(null);

    try {
      const result = await api.finishRoleplay({
        sessionId: isOwner ? sessionId : null,
        sandboxAuditNotes: isOwner ? null : auditNotes,
      });
      setSummary(result);
      if (!isOwner) {
        saveSandboxSession(null);
      }
      if (result.totalMistakes === 0) {
        setCelebrating(true);
      }
    } catch (err) {
      setError(getFriendlyErrorMessage(err));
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
    setShouldWrapUp(false);
    setCelebrating(false);
    setError(null);
    saveSandboxSession(null);
  };

  const toggleRevealMessage = (messageId: string) => {
    setMessages((prev) => prev.map((m) => (m.id === messageId ? { ...m, revealed: !m.revealed } : m)));
  };

  const attachAudioToMessage = (messageId: string, audioBase64: string) => {
    setMessages((prev) => prev.map((m) => (m.id === messageId ? { ...m, audioBase64 } : m)));
  };

  if (!scenario) {
    return (
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white p-6 shadow-sm vice-hairline-top sm:p-8">
          <div className="mb-2 font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-[#6B7280]">
            TRYB 01 / ROLEPLAY
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#09090B]">
            Rozmowa sytuacyjna po hiszpańsku
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[#52525B]">
            Rozmawiaj na żywo głosem w realistycznych sytuacjach na poziomie A1–A2. Asystentka trzyma się Twojego
            zakresu gramatyki i cicho zapisuje błędy do raportu końcowego, nie przerywając rozmowy.
          </p>

          <div className="mt-6 space-y-3">
            <label
              htmlFor="roleplay-topic-select"
              className="block font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-[#6B7280]"
            >
              WYBIERZ TEMAT
            </label>
            <div className="flex flex-col gap-3 sm:flex-row">
              <select
                id="roleplay-topic-select"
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
                  <MessageSquare className="h-4 w-4" />
                )}
                <span>{starting ? 'Przygotowuję...' : 'Rozpocznij rozmowę'}</span>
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

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <MissionCard
        scenario={scenario}
        topicTitle={activeTopicTitle}
        completedGoalIndexes={completedGoals}
        mascotState={mascotState}
        audioLevel={audioLevel}
      />

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Audio-first conversation feed */}
      <section className="rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-sm sm:p-5">
        <div className="space-y-4">
          {messages.map((message) => {
            if (message.role === 'User') {
              return (
                <div key={message.id} className="flex justify-end">
                  <div className="max-w-[85%] rounded-2xl rounded-tr-sm bg-[#18181B] px-4 py-3 text-sm text-white shadow-sm">
                    <div className="mb-1 font-mono text-[10px] uppercase tracking-wider text-zinc-400">
                      TWOJA WYPOWIEDŹ
                    </div>
                    <p className="leading-relaxed">{message.transcript}</p>
                  </div>
                </div>
              );
            }

            return (
              <div key={message.id} className="flex justify-start">
                <div className="max-w-[90%] space-y-2.5 rounded-2xl rounded-tl-sm border border-[#E5E7EB] bg-[#FAFAFA] px-4 py-3.5">
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-mono text-[10px] font-medium uppercase tracking-wider text-[#6B7280]">
                      ELVIRA (ASYSTENTKA)
                    </span>
                  </div>

                  <p
                    className={`text-sm leading-relaxed text-[#09090B] transition-all duration-200 ${
                      message.revealed ? '' : 'select-none blur-[6px]'
                    }`}
                  >
                    {message.transcript}
                  </p>

                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <AudioPlayer
                      audioBase64={message.audioBase64}
                      spanishText={message.transcript}
                      isOwner={isOwner}
                      onAudioLoaded={(loadedBase64) => attachAudioToMessage(message.id, loadedBase64)}
                      onSpeakingChange={setIsSpeaking}
                      onAudioLevelChange={setAudioLevel}
                      onError={setError}
                    />

                    <button
                      type="button"
                      onClick={() => toggleRevealMessage(message.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-xs font-medium text-[#52525B] transition-colors hover:border-[#D4D4D8] hover:text-[#09090B]"
                    >
                      {message.revealed ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                      <span>{message.revealed ? 'Ukryj tekst' : 'Pokaż tekst'}</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}

          {sendingTurn && (
            <div className="flex justify-start">
              <div className="inline-flex items-center gap-2 rounded-2xl border border-[#E5E7EB] bg-[#FAFAFA] px-4 py-3 text-xs text-[#6B7280]">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#EC4899]" />
                <span>Przetwarzam Twoją wypowiedź...</span>
              </div>
            </div>
          )}

          <div ref={chatEndRef} />
        </div>

        {/* Bottom recorder bar or end-of-session report */}
        {!summary ? (
          <div className="mt-6 border-t border-[#E5E7EB] pt-5">
            {shouldWrapUp && (
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-900">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  Cele misji zostały zrealizowane — możesz zakończyć rozmowę i sprawdzić raport błędów.
                </span>
              </div>
            )}

            <VoiceRecorder
              disabled={sendingTurn || finishing || (!isOwner && !sandboxAvailable)}
              isActive={isActive}
              isModalOpen={isModalOpen}
              onRecordingChange={setIsRecording}
              onAudioLevelChange={setAudioLevel}
              onAudioReady={(blob, mimeType) => void handleAudioReady(blob, mimeType)}
              onError={setError}
            />

            <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E7EB] pt-4">
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-white px-3.5 py-2 text-xs font-medium text-[#52525B] transition-colors hover:bg-[#FAFAFA] hover:text-[#09090B]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Zmień temat</span>
              </button>

              <button
                type="button"
                onClick={() => void handleFinish()}
                disabled={finishing || sendingTurn}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#18181B] bg-white px-4 py-2 text-xs font-medium text-[#09090B] transition-colors hover:bg-[#09090B] hover:text-white disabled:opacity-45"
              >
                {finishing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Flag className="h-3.5 w-3.5" />}
                <span>Zakończ i pokaż raport</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-6 space-y-4 border-t border-[#E5E7EB] pt-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#6B7280]">
                  RAPORT PO SESJI
                </div>
                <h3 className="mt-0.5 text-lg font-semibold text-[#09090B]">
                  {summary.totalMistakes === 0 ? (
                    <span className="vice-gradient-text">Świetnie — zero wykrytych błędów</span>
                  ) : (
                    `Wykryte uwagi językowe (${summary.totalMistakes})`
                  )}
                </h3>
              </div>

              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center gap-2 rounded-xl bg-[#09090B] px-4 py-2.5 text-xs font-medium text-white hover:bg-[#18181B]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Nowy scenariusz</span>
              </button>
            </div>

            {summary.auditNotes.length > 0 ? (
              <div className="overflow-x-auto rounded-xl border border-[#E5E7EB]">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#E5E7EB] bg-[#FAFAFA] font-mono text-[10px] uppercase tracking-wider text-[#6B7280]">
                    <tr>
                      <th className="px-3.5 py-2.5">Kategoria</th>
                      <th className="px-3.5 py-2.5">Powiedziałeś</th>
                      <th className="px-3.5 py-2.5">Poprawnie</th>
                      <th className="px-3.5 py-2.5">Zasada</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E7EB] bg-white">
                    {summary.auditNotes.map((note, idx) => (
                      <tr key={idx}>
                        <td className="whitespace-nowrap px-3.5 py-3 font-mono text-[11px] text-[#6B7280]">
                          {CATEGORY_LABELS[note.category ?? ''] ?? note.category ?? 'Ogólne'}
                        </td>
                        <td className="px-3.5 py-3 text-rose-700 line-through decoration-rose-300">
                          {note.userMistake || '—'}
                        </td>
                        <td className="px-3.5 py-3 font-medium text-emerald-700">{note.correctForm || '—'}</td>
                        <td className="px-3.5 py-3 text-[#52525B]">{note.shortRulePl || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-sm text-emerald-900">
                Wszystkie Twoje wypowiedzi w tej rozmowie były poprawne gramatycznie i naturalne.
              </p>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
