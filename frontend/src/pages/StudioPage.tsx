import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Loader2, MessageSquare, Shuffle, Zap } from 'lucide-react';
import { audioPlayback } from '../api/audioPlayback';
import { api, getFriendlyErrorMessage } from '../api/client';
import {
  loadStoredDrillSession,
  loadStoredSandboxRoleplay,
  saveStoredDrillSession,
  saveStoredSandboxRoleplay,
  type DrillSessionSeed,
  type RoleplayChatMessage,
  type RoleplaySessionSeed,
} from '../api/studioStorage';
import { AnimatedEllipsisText } from '../components/AnimatedEllipsisText';
import { DrillSessionView } from '../components/DrillSessionView';
import { MascotAvatar } from '../components/MascotAvatar';
import type { NotificationVariant } from '../components/NotificationDock';
import { RoleplaySessionView } from '../components/RoleplaySessionView';
import { TopicSelect } from '../components/TopicSelect';
import { useHasFinePointer } from '../hooks/useHasFinePointer';
import { useI18n } from '../i18n/I18nContext';
import type { StudioMode, TopicDto } from '../types/api';

interface StudioPageProps {
  mode: StudioMode;
  onModeChange: (nextMode: StudioMode) => void;
  topics: TopicDto[];
  isActive: boolean;
  isOwner: boolean;
  sandboxAvailable: boolean;
  isModalOpen: boolean;
  onRefreshAuth: () => Promise<void>;
  onNotify: (message: string, variant?: NotificationVariant) => void;
}

type ActiveStudioSession =
  | { mode: 'roleplay'; runKey: number; seed: RoleplaySessionSeed }
  | { mode: 'drill'; runKey: number; seed: DrillSessionSeed };

// Restores at most one in-progress session so both modes can never run concurrently.
function loadInitialSession(isOwner: boolean, preferredMode: StudioMode): ActiveStudioSession | null {
  const rp = isOwner ? null : loadStoredSandboxRoleplay();
  const dr = loadStoredDrillSession(isOwner);
  if (rp && dr) {
    if (preferredMode === 'drill') {
      saveStoredSandboxRoleplay(null);
      return { mode: 'drill', runKey: 0, seed: dr };
    }
    saveStoredDrillSession(null);
    return { mode: 'roleplay', runKey: 0, seed: rp };
  }
  if (rp) {
    return { mode: 'roleplay', runKey: 0, seed: rp };
  }
  if (dr) {
    return { mode: 'drill', runKey: 0, seed: dr };
  }
  return null;
}

// Unified minimalist voice workspace: shared topic & open-canvas launchpad locking strictly to one active session at a time.
export function StudioPage({
  mode,
  onModeChange,
  topics,
  isActive,
  isOwner,
  sandboxAvailable,
  isModalOpen,
  onRefreshAuth,
  onNotify,
}: StudioPageProps) {
  const { lang, t } = useI18n();
  const hasFinePointer = useHasFinePointer();
  const [selectedTopicId, setSelectedTopicId] = useState<string>('random');
  const [starting, setStarting] = useState(false);
  const [startHovered, setStartHovered] = useState(false);

  const [activeSession, setActiveSession] = useState<ActiveStudioSession | null>(() =>
    loadInitialSession(isOwner, mode),
  );

  // Keep external mode/URL requests aligned with the active session until the learner finishes or cancels it.
  useEffect(() => {
    if (isActive && activeSession && mode !== activeSession.mode) {
      onModeChange(activeSession.mode);
    }
  }, [activeSession, isActive, mode, onModeChange]);

  const selectedTopic = useMemo(() => {
    if (selectedTopicId === 'random') {
      return null;
    }
    return topics.find((item) => String(item.id) === selectedTopicId) ?? null;
  }, [selectedTopicId, topics]);

  const handleModeSwitch = (nextMode: StudioMode) => {
    if (nextMode === mode || starting || activeSession !== null) {
      return;
    }
    audioPlayback.stop();
    onModeChange(nextMode);
  };

  const startRoleplay = async () => {
    if (starting || activeSession !== null) {
      return;
    }
    if (!isOwner && !sandboxAvailable) {
      onNotify(t.conversation.demoLimitNotice, 'warning');
      return;
    }
    audioPlayback.unlock();
    setStarting(true);
    try {
      const topicId = selectedTopicId === 'random' ? null : Number(selectedTopicId);
      const response = await api.startRoleplay({ topicId, uiLang: isOwner ? 'pl' : lang });
      const opening: RoleplayChatMessage = {
        id: crypto.randomUUID(),
        role: 'Assistant',
        transcript: response.scenario.openingLineEs,
        translationPl: response.scenario.openingLinePl || undefined,
        audioBase64: response.audioBase64,
        revealed: false,
        showTranslation: false,
      };
      const seed: RoleplaySessionSeed = {
        sessionId: response.sessionId,
        topicId: response.topicId,
        topicTitle: response.topicTitle,
        scenario: response.scenario,
        completedGoalIndexes: [],
        messages: [opening],
        auditNotes: [],
        autoPlayOpening: true,
      };
      if (!isOwner) {
        saveStoredSandboxRoleplay({
          topicId: seed.topicId,
          topicTitle: seed.topicTitle,
          scenario: seed.scenario,
          completedGoalIndexes: [],
          messages: seed.messages,
          auditNotes: [],
        });
      }
      setActiveSession((prev) => ({ mode: 'roleplay', runKey: (prev?.runKey ?? 0) + 1, seed }));
      void onRefreshAuth();
    } catch (err) {
      onNotify(getFriendlyErrorMessage(err, lang), 'error');
    } finally {
      setStarting(false);
    }
  };

  const startDrill = async (allowRestart = false) => {
    if (starting || (!allowRestart && activeSession !== null)) {
      return;
    }
    if (!isOwner && !sandboxAvailable) {
      onNotify(t.practice.demoLimitNotice, 'warning');
      return;
    }
    audioPlayback.unlock();
    setStarting(true);
    saveStoredDrillSession(null);
    try {
      const topicId = selectedTopicId === 'random' ? null : Number(selectedTopicId);
      const response = await api.startDrill({ topicId, uiLang: isOwner ? 'pl' : lang });
      const seed: DrillSessionSeed = {
        isOwner,
        sessionId: response.sessionId,
        topicTitle: response.topicTitle,
        items: response.items,
        currentIndex: 0,
        evaluation: null,
        score: { perfect: 0, almost: 0, incorrect: 0 },
        completed: false,
      };
      saveStoredDrillSession(seed);
      setActiveSession((prev) => ({ mode: 'drill', runKey: (prev?.runKey ?? 0) + 1, seed }));
      void onRefreshAuth();
    } catch (err) {
      onNotify(getFriendlyErrorMessage(err, lang), 'error');
    } finally {
      setStarting(false);
    }
  };

  const isDrill = mode === 'drill';
  const startDisabled = starting || activeSession !== null || (!isOwner && !sandboxAvailable);

  const stageHint = starting
    ? isDrill
      ? t.practice.luciaStarting
      : t.conversation.luciaStarting
    : !hasFinePointer
      ? t.studio.hintTouch
      : isDrill
        ? t.studio.drillHintDesktop
        : t.studio.hintDesktop;

  return (
    <div className="w-full pt-3 pb-10 sm:pt-6 sm:pb-14">
      {/* Unified open-canvas launchpad: Mode -> Topic -> Live mood-shifting Lucia stage & Start CTA */}
      {!activeSession && (
        <section className="studio-blur-reveal mx-auto flex min-h-[calc(100dvh-11.5rem)] w-full max-w-6xl items-center px-4 sm:px-6">
          <div className="grid w-full items-center gap-8 lg:grid-cols-12 lg:gap-14">
            {/* Right (top on mobile): single mounted GPU Vice-rimmed stage crossfading smoothly between white and obsidian */}
            <div className="order-1 lg:order-2 lg:col-span-5">
              <div
                data-surface={isDrill ? 'dark' : 'light'}
                className={`home-mockup-light ${
                  isDrill
                    ? 'shadow-[0_28px_64px_-32px_rgba(0,0,0,0.82),0_14px_38px_-24px_rgba(236,72,153,0.34)]!'
                    : ''
                }`}
              >
                <div className="relative m-[1.5px] flex flex-col items-center overflow-hidden rounded-[18.5px] px-6 pt-20 pb-8 text-center sm:px-8 sm:pt-20 sm:pb-10">
                  <div
                    aria-hidden="true"
                    className={`home-dark-atmosphere pointer-events-none absolute inset-0 transition-opacity duration-500 ease-out ${
                      isDrill ? 'opacity-100' : 'opacity-0'
                    }`}
                  />

                  <div className="relative z-10 flex flex-col items-center">
                    <MascotAvatar
                      state={starting ? 'thinking' : 'idle'}
                      size="hero"
                      dark={isDrill}
                      interactive={!starting}
                      excited={!starting && !startDisabled && startHovered}
                      showGreeting
                    />

                    {/* Crossfading handwritten signature staying legible across both light and obsidian stages */}
                    <div className="relative mt-3.5 text-3xl leading-none select-none sm:text-4xl">
                      <span
                        aria-hidden={isDrill}
                        className={`habla-wordmark block pr-1 transition-opacity duration-400 ${
                          isDrill ? 'opacity-0' : 'opacity-100'
                        }`}
                      >
                        Lucia
                      </span>
                      <span
                        aria-hidden={!isDrill}
                        className={`habla-wordmark-dark pointer-events-none absolute inset-0 block pr-1 transition-opacity duration-400 ${
                          isDrill ? 'opacity-100' : 'opacity-0'
                        }`}
                      >
                        Lucia
                      </span>
                    </div>

                    <span
                      key={`tag-${mode}`}
                      className={`studio-enter mt-2.5 font-mono text-[10px] font-semibold tracking-[0.18em] uppercase ${
                        isDrill ? 'text-zinc-400' : 'text-ink-subtle'
                      }`}
                    >
                      {isDrill ? t.studio.drillStageTag : t.studio.roleplayStageTag}
                    </span>

                    <p
                      key={`hint-${mode}-${starting ? 'go' : 'idle'}`}
                      className={`studio-enter mt-2 hidden min-h-9 max-w-65 items-center justify-center text-xs leading-relaxed text-balance sm:flex ${
                        isDrill ? 'text-zinc-400' : 'text-ink-muted'
                      }`}
                    >
                      <AnimatedEllipsisText text={stageHint} />
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Left (bottom on mobile): clean 01 Mode -> 02 Topic -> Start flow directly over LivingBlueprintBackdrop */}
            <div className="order-2 flex min-w-0 flex-col gap-6 sm:gap-8 lg:order-1 lg:col-span-7">
              <header className="space-y-2 text-center lg:text-left">
                <span className="inline-flex items-center gap-2 font-mono text-[10px] font-semibold tracking-[0.18em] uppercase text-ink-subtle sm:text-[11px]">
                  <span className="h-1.5 w-1.5 rounded-full vice-gradient-bg" aria-hidden="true" />
                  <span>{t.studio.eyebrow}</span>
                </span>
                <p
                  key={mode}
                  className="studio-enter mx-auto max-w-xl font-display text-xl leading-snug font-semibold tracking-[-0.02em] text-balance text-ink sm:text-2xl lg:mx-0 lg:text-[28px]"
                >
                  {isDrill ? t.studio.drillTagline : t.studio.roleplayTagline}
                </p>
              </header>

              {/* Step 01 — Mode switcher with smoothly gliding Vice underline */}
              <div className="space-y-2.5">
                <span className="block text-center font-mono text-[10px] font-semibold tracking-[0.16em] uppercase text-ink-subtle lg:text-left">
                  {t.studio.stepMode}
                </span>

                <div
                  role="group"
                  aria-label={t.studio.modeSwitchAria}
                  className="relative grid grid-cols-2 border-b border-hairline"
                >
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none absolute bottom-0 left-0 h-0.5 w-1/2 vice-gradient-bg transition-transform duration-400 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                      isDrill ? 'translate-x-full' : 'translate-x-0'
                    }`}
                  />

                  <button
                    type="button"
                    onClick={() => handleModeSwitch('roleplay')}
                    aria-pressed={!isDrill}
                    disabled={starting}
                    className={`group flex flex-col items-center gap-1 px-2 py-3 text-center transition-colors duration-250 lg:items-start lg:text-left ${
                      !isDrill ? 'text-ink' : 'text-ink-faint hover:text-ink-strong'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2 font-display text-base font-bold tracking-tight sm:text-lg">
                      <MessageSquare
                        className={`h-4 w-4 transition-colors ${!isDrill ? 'text-vice-pink' : 'text-ink-icon group-hover:text-ink-muted'}`}
                        aria-hidden="true"
                      />
                      <span>{t.nav.conversation}</span>
                    </span>
                    <span className="font-mono text-[10px] tracking-[0.12em] uppercase text-ink-subtle">
                      {t.studio.roleplayMeta}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleModeSwitch('drill')}
                    aria-pressed={isDrill}
                    disabled={starting}
                    className={`group flex flex-col items-center gap-1 px-2 py-3 text-center transition-colors duration-250 lg:items-start lg:text-left ${
                      isDrill ? 'text-ink' : 'text-ink-faint hover:text-ink-strong'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2 font-display text-base font-bold tracking-tight sm:text-lg">
                      <Zap
                        className={`h-4 w-4 transition-colors ${isDrill ? 'text-vice-orange' : 'text-ink-icon group-hover:text-ink-muted'}`}
                        aria-hidden="true"
                      />
                      <span>{t.nav.practice}</span>
                    </span>
                    <span className="font-mono text-[10px] tracking-[0.12em] uppercase text-ink-subtle">
                      {t.studio.drillMeta}
                    </span>
                  </button>
                </div>
              </div>

              {/* Step 02 — Shared topic selector + flat borderless editorial scope rail */}
              <div className="space-y-3">
                <div className="flex items-center justify-between font-mono text-[10px] font-semibold tracking-[0.16em] uppercase text-ink-subtle">
                  <label htmlFor="studio-topic-select">{t.studio.stepTopic}</label>
                  <span>{selectedTopic ? `${t.studio.levelLabel} · ${selectedTopic.level}` : t.studio.topicsCount(topics.length)}</span>
                </div>

                <TopicSelect
                  id="studio-topic-select"
                  topics={topics}
                  value={selectedTopicId}
                  onChange={setSelectedTopicId}
                  disabled={starting}
                />

                <div className="editorial-rail flex h-18 flex-col justify-center sm:h-20">
                  {selectedTopic ? (
                    <ul className="studio-scroll space-y-1 overflow-y-auto pr-1 text-left">
                      {selectedTopic.grammarFocus.map((item, idx) => (
                        <li key={idx} className="flex items-start gap-2 text-xs leading-snug text-ink-strong">
                          <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full vice-gradient-bg" aria-hidden="true" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-xs leading-relaxed text-pretty text-ink-muted">{t.studio.randomHint}</p>
                  )}
                </div>
              </div>

              {/* Launch bar — quiet spec strip + primary Start CTA */}
              <div className="flex flex-col items-center gap-4 border-t border-hairline pt-5 sm:flex-row sm:justify-between">
                <span className="inline-flex items-center gap-2 font-mono text-[10.5px] font-semibold tracking-[0.15em] uppercase text-ink-muted">
                  <span>{selectedTopic ? t.studio.levelLabel : t.studio.randomLabel}</span>
                  <span className="studio-nav-slash h-3!" aria-hidden="true" />
                  <span className="vice-gradient-text-flow">{selectedTopic ? selectedTopic.level : 'A1-A2'}</span>
                  <span className="studio-nav-slash h-3!" aria-hidden="true" />
                  <span>{isDrill ? t.studio.drillMeta : t.studio.roleplayMeta}</span>
                </span>

                <button
                  type="button"
                  onClick={() => void (isDrill ? startDrill() : startRoleplay())}
                  onMouseEnter={() => setStartHovered(true)}
                  onMouseLeave={() => setStartHovered(false)}
                  onFocus={() => setStartHovered(true)}
                  onBlur={() => setStartHovered(false)}
                  disabled={startDisabled}
                  className="studio-btn-primary inline-flex w-full shrink-0 items-center justify-center gap-2 px-7 py-3 text-sm sm:w-auto sm:px-8"
                >
                  {starting ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : selectedTopicId === 'random' ? (
                    <Shuffle className="h-4 w-4" aria-hidden="true" />
                  ) : null}
                  <span>
                    <AnimatedEllipsisText
                      text={
                        starting
                          ? isDrill
                            ? t.practice.startingButton
                            : t.conversation.startingButton
                          : isDrill
                            ? t.practice.startButton
                            : t.conversation.startButton
                      }
                    />
                  </span>
                  {!starting && <ArrowRight className="h-4 w-4" aria-hidden="true" />}
                </button>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Single active session — must be finished or cancelled before starting the other mode */}
      {activeSession?.mode === 'roleplay' && (
        <RoleplaySessionView
          key={`rp-${activeSession.runKey}`}
          seed={activeSession.seed}
          isActive={isActive}
          isOwner={isOwner}
          sandboxAvailable={sandboxAvailable}
          isModalOpen={isModalOpen}
          onRefreshAuth={onRefreshAuth}
          onNotify={onNotify}
          onExit={() => setActiveSession(null)}
        />
      )}

      {activeSession?.mode === 'drill' && (
        <DrillSessionView
          key={`dr-${activeSession.runKey}`}
          seed={activeSession.seed}
          isActive={isActive}
          isOwner={isOwner}
          sandboxAvailable={sandboxAvailable}
          isModalOpen={isModalOpen}
          restarting={starting}
          onRefreshAuth={onRefreshAuth}
          onNotify={onNotify}
          onRestart={() => void startDrill(true)}
          onExit={() => setActiveSession(null)}
        />
      )}
    </div>
  );
}
