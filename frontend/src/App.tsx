import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Lock,
  LogOut,
  MessageSquare,
  ShieldCheck,
  Target,
  Volume2,
  Zap,
} from 'lucide-react';
import { audioPlayback } from './api/audioPlayback';
import { api, getFriendlyErrorMessage } from './api/client';
import { OwnerLoginModal } from './components/OwnerLoginModal';
import { DrillPage } from './pages/DrillPage';
import { RoleplayPage } from './pages/RoleplayPage';
import { TopicsPage } from './pages/TopicsPage';
import { WeakSpotsPage } from './pages/WeakSpotsPage';
import type { AppTab, AuthMeResponse, TopicDto, VoiceOption } from './types/api';

const VOICE_STORAGE_KEY = 'habla_selected_voice';

function loadSavedVoice(): VoiceOption {
  try {
    const saved = localStorage.getItem(VOICE_STORAGE_KEY);
    return saved === 'alvaro' ? 'alvaro' : 'elvira';
  } catch {
    return 'elvira';
  }
}

// Top-level application shell managing Owner Vault/Sandbox auth state, voice selection, and mode routing.
export function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('roleplay');
  const [voice, setVoice] = useState<VoiceOption>(loadSavedVoice);
  const [auth, setAuth] = useState<AuthMeResponse>({
    isOwner: false,
    sandboxRemainingTurns: 10,
    sandboxAvailable: true,
  });
  const [topics, setTopics] = useState<TopicDto[]>([]);
  const [loadingBootstrap, setLoadingBootstrap] = useState(true);
  const [bootstrapError, setBootstrapError] = useState<string | null>(null);
  const [loginModalOpen, setLoginModalOpen] = useState(false);

  const refreshAuth = useCallback(async () => {
    const me = await api.getAuthMe();
    setAuth(me);
  }, []);

  const refreshTopics = useCallback(async () => {
    const list = await api.getTopics();
    setTopics(list);
  }, []);

  const bootstrap = useCallback(async () => {
    setBootstrapError(null);
    try {
      const [me, topicList] = await Promise.all([api.getAuthMe(), api.getTopics()]);
      setAuth(me);
      setTopics(topicList);
    } catch (err) {
      setBootstrapError(getFriendlyErrorMessage(err));
    } finally {
      setLoadingBootstrap(false);
    }
  }, []);

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  const handleVoiceChange = (nextVoice: VoiceOption) => {
    setVoice(nextVoice);
    try {
      localStorage.setItem(VOICE_STORAGE_KEY, nextVoice);
    } catch {
      // Ignore storage errors cleanly.
    }
  };

  const handleTabChange = (nextTab: AppTab) => {
    audioPlayback.stop();
    setActiveTab(nextTab);
  };

  const handleUnlocked = async () => {
    await bootstrap();
  };

  const handleLogout = async () => {
    try {
      await api.logoutOwner();
      if (activeTab === 'topics' || activeTab === 'weakspots') {
        setActiveTab('roleplay');
      }
      await bootstrap();
    } catch (err) {
      setBootstrapError(getFriendlyErrorMessage(err));
    }
  };

  const navItems: { id: AppTab; label: string; icon: typeof MessageSquare; ownerOnly?: boolean }[] = [
    { id: 'roleplay', label: 'Roleplay', icon: MessageSquare },
    { id: 'drill', label: 'Voice Drill', icon: Zap },
    { id: 'topics', label: 'Materiały', icon: BookOpen, ownerOnly: true },
    { id: 'weakspots', label: 'Słabe punkty', icon: Target, ownerOnly: true },
  ];

  const visibleNavItems = navItems.filter((item) => !item.ownerOnly || auth.isOwner);

  return (
    <div className="flex min-h-screen flex-col">
      {/* Clean editorial top navigation header */}
      <header className="sticky top-0 z-30 border-b border-[#E5E7EB] bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          {/* Brand */}
          <div className="flex items-center gap-2.5">
            <span className="h-2.5 w-2.5 rounded-full vice-gradient-bg" aria-hidden="true" />
            <span className="text-base font-bold tracking-tight text-[#09090B]">Habla</span>
            <span className="hidden rounded-md border border-[#E5E7EB] bg-[#FAFAFA] px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wider text-[#6B7280] sm:inline">
              ES-ES
            </span>
          </div>

          {/* Right controls: voice selector & access mode pill */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Voice selector */}
            <div
              className="inline-flex items-center rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] p-0.5"
              role="group"
              aria-label="Wybór głosu lektora"
            >
              <Volume2 className="ml-2 mr-1 hidden h-3.5 w-3.5 text-[#6B7280] sm:inline" />
              {(['elvira', 'alvaro'] as const).map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => handleVoiceChange(option)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium capitalize transition-colors ${
                    voice === option ? 'bg-[#09090B] text-white' : 'text-[#52525B] hover:text-[#09090B]'
                  }`}
                >
                  {option}
                </button>
              ))}
            </div>

            {/* Access status pill */}
            {auth.isOwner ? (
              <div className="inline-flex items-center gap-1.5">
                <span className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 font-mono text-[11px] font-medium text-[#09090B] vice-pill-border">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                  <span className="hidden sm:inline">Tryb Właściciela</span>
                  <span className="sm:hidden">Właściciel</span>
                </span>
                <button
                  type="button"
                  onClick={() => void handleLogout()}
                  title="Wyloguj z Trybu Właściciela"
                  aria-label="Wyloguj z Trybu Właściciela"
                  className="rounded-xl border border-[#E5E7EB] bg-white p-1.5 text-[#52525B] transition-colors hover:border-[#D4D4D8] hover:text-[#09090B]"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setLoginModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 font-mono text-[11px] font-medium text-[#09090B] transition-opacity hover:opacity-90 vice-pill-border"
                title="Odblokuj Tryb Właściciela"
              >
                <Lock className="h-3 w-3 text-[#6B7280]" />
                <span>
                  {auth.sandboxAvailable
                    ? `Tryb Demo: ${auth.sandboxRemainingTurns}/10 tur`
                    : 'Demo: limit wyczerpany'}
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Mode switcher tabs */}
        <nav className="mx-auto flex max-w-5xl items-center gap-1 overflow-x-auto px-4 sm:px-6" aria-label="Tryby aplikacji">
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleTabChange(item.id)}
                className={`relative inline-flex shrink-0 items-center gap-1.5 px-3 py-2.5 text-xs font-medium transition-colors sm:text-sm ${
                  isActive ? 'text-[#09090B]' : 'text-[#6B7280] hover:text-[#18181B]'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{item.label}</span>
                {isActive && (
                  <span className="absolute right-1 bottom-0 left-1 h-0.5 rounded-full vice-gradient-bg" />
                )}
              </button>
            );
          })}
        </nav>
      </header>

      {/* Main content area */}
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
        {bootstrapError && (
          <div className="mx-auto mb-6 flex max-w-2xl items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{bootstrapError}</span>
          </div>
        )}

        {loadingBootstrap ? (
          <div className="flex flex-col items-center justify-center gap-3 py-20 text-xs text-[#6B7280]">
            <span className="h-8 w-8 animate-spin rounded-full border-2 border-[#E5E7EB] border-t-[#EC4899]" />
            <span className="font-mono uppercase tracking-[0.14em]">ŁADOWANIE HABLA...</span>
          </div>
        ) : (
          <>
            {activeTab === 'roleplay' && (
              <RoleplayPage
                topics={topics}
                voice={voice}
                isOwner={auth.isOwner}
                sandboxAvailable={auth.sandboxAvailable}
                isModalOpen={loginModalOpen}
                onRefreshAuth={refreshAuth}
              />
            )}
            {activeTab === 'drill' && (
              <DrillPage
                topics={topics}
                voice={voice}
                isOwner={auth.isOwner}
                sandboxAvailable={auth.sandboxAvailable}
                isModalOpen={loginModalOpen}
                onRefreshAuth={refreshAuth}
              />
            )}
            {activeTab === 'topics' && auth.isOwner && (
              <TopicsPage topics={topics} onRefreshTopics={refreshTopics} />
            )}
            {activeTab === 'weakspots' && auth.isOwner && <WeakSpotsPage />}
          </>
        )}
      </main>

      <OwnerLoginModal
        isOpen={loginModalOpen}
        onClose={() => setLoginModalOpen(false)}
        onUnlocked={handleUnlocked}
      />
    </div>
  );
}
