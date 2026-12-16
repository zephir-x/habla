import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Lock,
  LogOut,
  MessageSquare,
  ShieldCheck,
  Target,
  Zap,
} from 'lucide-react';
import { audioPlayback } from './api/audioPlayback';
import { api, getFriendlyErrorMessage } from './api/client';
import { OwnerLoginModal } from './components/OwnerLoginModal';
import { DrillPage } from './pages/DrillPage';
import { RoleplayPage } from './pages/RoleplayPage';
import { TopicsPage } from './pages/TopicsPage';
import { WeakSpotsPage } from './pages/WeakSpotsPage';
import type { AppTab, AuthMeResponse, TopicDto } from './types/api';

function clearEphemeralSessionStorage(): void {
  try {
    sessionStorage.removeItem('habla_sandbox_roleplay_v1');
    sessionStorage.removeItem('habla_drill_session_v1');
    sessionStorage.removeItem('habla_active_pdf_job_v1');
  } catch {
    // Ignore storage access errors cleanly.
  }
}

// Top-level application shell keeping tab views mounted with isActive guards and dynamic Demo quota limits.
export function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('roleplay');
  const [auth, setAuth] = useState<AuthMeResponse>({
    isOwner: false,
    sandboxRemainingTurns: 10,
    sandboxMaxTurns: 10,
    sandboxAvailable: true,
  });
  const [authRevision, setAuthRevision] = useState(0);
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

  const handleTabChange = (nextTab: AppTab) => {
    audioPlayback.stop();
    setActiveTab(nextTab);
  };

  const handleUnlocked = async () => {
    clearEphemeralSessionStorage();
    await bootstrap();
    setAuthRevision((prev) => prev + 1);
  };

  const handleLogout = async () => {
    try {
      await api.logoutOwner();
      clearEphemeralSessionStorage();
      if (activeTab === 'topics' || activeTab === 'weakspots') {
        setActiveTab('roleplay');
      }
      await bootstrap();
      setAuthRevision((prev) => prev + 1);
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
    <div className="relative flex min-h-screen flex-col">
      {/* Subtle fixed background texture fading smoothly into #FAFAFA from 60% viewport height */}
      <div
        className="pointer-events-none fixed inset-0 -z-10 bg-cover bg-top bg-no-repeat bg-pattern-fade"
        style={{ backgroundImage: "url('/bg-pattern.webp')" }}
        aria-hidden="true"
      />

      {/* Clean editorial top navigation header */}
      <header className="sticky top-0 z-30 border-b border-[#E5E7EB] bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          {/* Brand with crisp custom logo */}
          <div className="flex items-center gap-2.5">
            <img
              src="/logo.webp"
              alt="Logo Habla"
              width={36}
              height={36}
              className="h-9 w-9 shrink-0 object-contain"
            />
            <span className="text-base font-bold tracking-tight text-[#09090B]">Habla</span>
            <span className="hidden rounded-md border border-[#E5E7EB] bg-[#FAFAFA] px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wider text-[#6B7280] sm:inline">
              ES-ES
            </span>
          </div>

          {/* Right control: access mode status pill */}
          <div className="flex items-center gap-2">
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
                    ? `Tryb Demo: ${auth.sandboxRemainingTurns}/${auth.sandboxMaxTurns} tur`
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

      {/* Main content area — tabs remain mounted in DOM to preserve active sessions and PDF polling */}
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
            <div className={activeTab === 'roleplay' ? 'block' : 'hidden'}>
              <RoleplayPage
                key={`roleplay-${authRevision}`}
                topics={topics}
                isActive={activeTab === 'roleplay'}
                isOwner={auth.isOwner}
                sandboxAvailable={auth.sandboxAvailable}
                isModalOpen={loginModalOpen}
                onRefreshAuth={refreshAuth}
              />
            </div>

            <div className={activeTab === 'drill' ? 'block' : 'hidden'}>
              <DrillPage
                key={`drill-${authRevision}`}
                topics={topics}
                isActive={activeTab === 'drill'}
                isOwner={auth.isOwner}
                sandboxAvailable={auth.sandboxAvailable}
                isModalOpen={loginModalOpen}
                onRefreshAuth={refreshAuth}
              />
            </div>

            {auth.isOwner && (
              <>
                <div className={activeTab === 'topics' ? 'block' : 'hidden'}>
                  <TopicsPage
                    topics={topics}
                    isActive={activeTab === 'topics'}
                    onRefreshTopics={refreshTopics}
                  />
                </div>

                <div className={activeTab === 'weakspots' ? 'block' : 'hidden'}>
                  <WeakSpotsPage isActive={activeTab === 'weakspots'} />
                </div>
              </>
            )}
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
