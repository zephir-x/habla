import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Lock,
  LogOut,
  MessageSquare,
  Target,
  Zap,
} from 'lucide-react';
import { audioPlayback } from './api/audioPlayback';
import { api, getFriendlyErrorMessage } from './api/client';
import {
  NotificationDock,
  type AppNotification,
  type NotificationVariant,
} from './components/NotificationDock';
import { OwnerLoginModal } from './components/OwnerLoginModal';
import { SoundDock } from './components/SoundDock';
import { StudioCursor } from './components/StudioCursor';
import { DrillPage } from './pages/DrillPage';
import { RoleplayPage } from './pages/RoleplayPage';
import { TopicsPage } from './pages/TopicsPage';
import { WeakSpotsPage } from './pages/WeakSpotsPage';
import type { AppTab, AuthMeResponse, TopicDto } from './types/api';

interface TabConfig {
  id: AppTab;
  path: string;
  label: string;
  icon: typeof MessageSquare;
  ownerOnly?: boolean;
}

const NAV_TABS: readonly TabConfig[] = [
  { id: 'roleplay', path: '/roleplay', label: 'Roleplay', icon: MessageSquare },
  { id: 'drill', path: '/voice-drill', label: 'Voice Drill', icon: Zap },
  { id: 'topics', path: '/materialy', label: 'Materiały', icon: BookOpen, ownerOnly: true },
  { id: 'weakspots', path: '/slabe-punkty', label: 'Słabe punkty', icon: Target, ownerOnly: true },
];

function getTabConfig(tab: AppTab): TabConfig {
  return NAV_TABS.find((item) => item.id === tab) ?? NAV_TABS[0];
}

function resolveTabFromPath(pathname: string): AppTab {
  const normalized = pathname.replace(/\/+$/, '').toLowerCase();
  const matched = NAV_TABS.find((item) => item.path === normalized);
  return matched ? matched.id : 'roleplay';
}

function clearEphemeralSessionStorage(): void {
  try {
    sessionStorage.removeItem('habla_sandbox_roleplay_v1');
    sessionStorage.removeItem('habla_drill_session_v1');
    sessionStorage.removeItem('habla_active_pdf_job_v1');
  } catch {
    // Ignore storage access errors cleanly.
  }
}

// Open-canvas studio shell with clean History API routing, dynamic tab titles, sticky navbar, full-page scroll, and floating docks.
export function App() {
  const [activeTab, setActiveTab] = useState<AppTab>(() => resolveTabFromPath(window.location.pathname));
  const [auth, setAuth] = useState<AuthMeResponse>({
    isOwner: false,
    sandboxRemainingTurns: 10,
    sandboxMaxTurns: 10,
    sandboxAvailable: true,
  });
  const [authRevision, setAuthRevision] = useState(0);
  const [topics, setTopics] = useState<TopicDto[]>([]);
  const [loadingBootstrap, setLoadingBootstrap] = useState(true);
  const [loginModalOpen, setLoginModalOpen] = useState(false);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);

  const toastTimersRef = useRef<Map<string, number>>(new Map());

  const dismissNotification = useCallback((id: string) => {
    const timer = toastTimersRef.current.get(id);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      toastTimersRef.current.delete(id);
    }
    setNotifications((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const notify = useCallback(
    (message: string, variant: NotificationVariant = 'error') => {
      const trimmed = message.trim();
      if (!trimmed) {
        return;
      }

      const durationMs = variant === 'error' || variant === 'warning' ? 8000 : 5000;
      const id = crypto.randomUUID();

      setNotifications((prev) => {
        const deduplicated = prev.filter((existing) => existing.message !== trimmed);
        return [...deduplicated.slice(-2), { id, variant, message: trimmed, durationMs }];
      });

      const timer = window.setTimeout(() => {
        dismissNotification(id);
      }, durationMs);
      toastTimersRef.current.set(id, timer);
    },
    [dismissNotification],
  );

  const navigateToTab = useCallback((nextTab: AppTab, replace = false) => {
    const targetPath = getTabConfig(nextTab).path;
    if (window.location.pathname !== targetPath) {
      if (replace) {
        window.history.replaceState(null, '', targetPath);
      } else {
        window.history.pushState(null, '', targetPath);
      }
    }
    setActiveTab(nextTab);
  }, []);

  useEffect(() => {
    const timers = toastTimersRef.current;
    return () => {
      timers.forEach((timerId) => window.clearTimeout(timerId));
      timers.clear();
    };
  }, []);

  // Sync browser tab title ("Habla | <Tab>") and normalize root/unknown URLs.
  useEffect(() => {
    const config = getTabConfig(activeTab);
    document.title = `Habla | ${config.label}`;
    if (window.location.pathname !== config.path) {
      window.history.replaceState(null, '', config.path);
    }
  }, [activeTab]);

  // Support browser Back/Forward navigation cleanly with Owner-route guard.
  useEffect(() => {
    const handlePopState = () => {
      audioPlayback.stop();
      const requested = resolveTabFromPath(window.location.pathname);
      const config = getTabConfig(requested);
      if (config.ownerOnly && !auth.isOwner) {
        navigateToTab('roleplay', true);
      } else {
        setActiveTab(requested);
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [auth.isOwner, navigateToTab]);

  const refreshAuth = useCallback(async () => {
    const me = await api.getAuthMe();
    setAuth(me);
  }, []);

  const refreshTopics = useCallback(async () => {
    const list = await api.getTopics();
    setTopics(list);
  }, []);

  const bootstrap = useCallback(async () => {
    try {
      const [me, topicList] = await Promise.all([api.getAuthMe(), api.getTopics()]);
      setAuth(me);
      setTopics(topicList);
      if (!me.isOwner && getTabConfig(resolveTabFromPath(window.location.pathname)).ownerOnly) {
        navigateToTab('roleplay', true);
      }
    } catch (err) {
      notify(getFriendlyErrorMessage(err), 'error');
    } finally {
      setLoadingBootstrap(false);
    }
  }, [navigateToTab, notify]);

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  const handleTabChange = (nextTab: AppTab) => {
    audioPlayback.stop();
    navigateToTab(nextTab);
    window.scrollTo(0, 0);
  };

  const handleUnlocked = async () => {
    clearEphemeralSessionStorage();
    await bootstrap();
    setAuthRevision((prev) => prev + 1);
    notify('Tryb Właściciela został odblokowany.', 'success');
  };

  const handleLogout = async () => {
    try {
      await api.logoutOwner();
      clearEphemeralSessionStorage();
      if (getTabConfig(activeTab).ownerOnly) {
        navigateToTab('roleplay', true);
      }
      await bootstrap();
      setAuthRevision((prev) => prev + 1);
      notify('Wylogowano z Trybu Właściciela.', 'info');
    } catch (err) {
      notify(getFriendlyErrorMessage(err), 'error');
    }
  };

  const visibleNavItems = NAV_TABS.filter((item) => !item.ownerOnly || auth.isOwner);

  return (
    <div className="relative flex min-h-dvh flex-col">
      {/* Lightweight GPU ring-only cursor and whisper-soft ambient background aura */}
      <StudioCursor />

      {/* Static full-viewport background pattern anchored while page content scrolls over it */}
      <div
        className="pointer-events-none fixed inset-0 -z-10 bg-cover bg-top bg-no-repeat bg-pattern-fade"
        style={{ backgroundImage: "url('/bg-pattern.webp')" }}
        aria-hidden="true"
      />

      {/* Sticky editorial studio navbar with handwritten brand wordmark and diagonal-slash tab dividers */}
      <header className="sticky top-0 z-30 border-b border-[#E4E4E7] bg-white">
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
          {/* Brand lockup */}
          <div className="flex shrink-0 items-center gap-2.5">
            <img
              src="/logo.webp"
              alt="Logo Habla"
              width={34}
              height={34}
              className="h-8 w-8 shrink-0 object-contain sm:h-9 sm:w-9"
            />
            <span className="habla-wordmark pr-1 text-2xl leading-none tracking-normal select-none sm:text-[26px]">
              Habla
            </span>
          </div>

          {/* Desktop diagonal-slash navigation */}
          <nav className="hidden items-center gap-1 md:flex" aria-label="Tryby aplikacji">
            {visibleNavItems.map((item, idx) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <Fragment key={item.id}>
                  {idx > 0 && <span className="studio-nav-slash mx-1.5" aria-hidden="true" />}
                  <button
                    type="button"
                    data-active={isActive}
                    onClick={() => handleTabChange(item.id)}
                    className="studio-nav-tab inline-flex shrink-0 items-center gap-1.5 px-3 py-2 text-[13px] font-medium text-[#6B7280]"
                  >
                    <Icon className={`h-3.5 w-3.5 ${isActive ? 'text-[#EC4899]' : ''}`} />
                    <span>{item.label}</span>
                  </button>
                </Fragment>
              );
            })}
          </nav>

          {/* Right control: unified obsidian access capsule */}
          <div className="flex shrink-0 items-center">
            {auth.isOwner ? (
              <div className="studio-access-capsule inline-flex items-center overflow-hidden rounded-full">
                <div className="inline-flex items-center gap-2 py-1.5 pr-2.5 pl-3.5">
                  <span className="h-1.5 w-1.5 rounded-full vice-gradient-flow" aria-hidden="true" />
                  <span className="font-mono text-[11px] font-medium tracking-wider uppercase text-white">
                    Właściciel
                  </span>
                </div>
                <span
                  className="mx-0.5 inline-block h-4 w-px shrink-0 rotate-[22deg] bg-gradient-to-b from-transparent via-zinc-500 to-transparent"
                  aria-hidden="true"
                />
                <button
                  type="button"
                  onClick={() => void handleLogout()}
                  title="Wyloguj z Trybu Właściciela"
                  aria-label="Wyloguj z Trybu Właściciela"
                  className="inline-flex items-center justify-center px-2.5 py-1.5 text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-white"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setLoginModalOpen(true)}
                className="studio-access-capsule inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 font-mono text-[11px] font-medium tracking-wide"
                title="Odblokuj Tryb Właściciela"
              >
                <Lock className="h-3 w-3 text-[#EC4899]" />
                <span>
                  {auth.sandboxAvailable
                    ? `Demo · ${auth.sandboxRemainingTurns}/${auth.sandboxMaxTurns}`
                    : 'Demo · limit'}
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Mobile diagonal-slash navigation row */}
        <nav
          className="mx-auto flex w-full max-w-5xl items-center gap-0.5 overflow-x-auto border-t border-[#F4F4F5] px-4 md:hidden"
          aria-label="Tryby aplikacji (mobile)"
        >
          {visibleNavItems.map((item, idx) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <Fragment key={item.id}>
                {idx > 0 && <span className="studio-nav-slash mx-1" aria-hidden="true" />}
                <button
                  type="button"
                  data-active={isActive}
                  onClick={() => handleTabChange(item.id)}
                  className="studio-nav-tab inline-flex shrink-0 items-center gap-1.5 px-2.5 py-2 text-xs font-medium text-[#6B7280]"
                >
                  <Icon className={`h-3.5 w-3.5 ${isActive ? 'text-[#EC4899]' : ''}`} />
                  <span>{item.label}</span>
                </button>
              </Fragment>
            );
          })}
        </nav>
      </header>

      {/* Global centered floating notification dock (zero layout shift) */}
      <NotificationDock notifications={notifications} onDismiss={dismissNotification} />

      {/* Unified open-canvas workspace with natural full-page scrolling */}
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pt-6 pb-16 sm:px-6 sm:pt-7 sm:pb-20">
        {loadingBootstrap ? (
          <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 text-xs text-[#6B7280]">
            <span className="h-9 w-9 animate-spin rounded-full border-2 border-[#E4E4E7] border-t-[#EC4899]" />
            <span className="font-mono uppercase tracking-[0.16em]">ŁADOWANIE HABLA...</span>
          </div>
        ) : (
          <>
            <div className={activeTab === 'roleplay' ? 'studio-blur-reveal block' : 'hidden'}>
              <RoleplayPage
                key={`roleplay-${authRevision}`}
                topics={topics}
                isActive={activeTab === 'roleplay'}
                isOwner={auth.isOwner}
                sandboxAvailable={auth.sandboxAvailable}
                isModalOpen={loginModalOpen}
                onRefreshAuth={refreshAuth}
                onNotify={notify}
              />
            </div>

            <div className={activeTab === 'drill' ? 'studio-blur-reveal block' : 'hidden'}>
              <DrillPage
                key={`drill-${authRevision}`}
                topics={topics}
                isActive={activeTab === 'drill'}
                isOwner={auth.isOwner}
                sandboxAvailable={auth.sandboxAvailable}
                isModalOpen={loginModalOpen}
                onRefreshAuth={refreshAuth}
                onNotify={notify}
              />
            </div>

            {auth.isOwner && (
              <>
                <div className={activeTab === 'topics' ? 'studio-blur-reveal block' : 'hidden'}>
                  <TopicsPage
                    topics={topics}
                    isActive={activeTab === 'topics'}
                    onRefreshTopics={refreshTopics}
                    onNotify={notify}
                  />
                </div>

                <div className={activeTab === 'weakspots' ? 'studio-blur-reveal block' : 'hidden'}>
                  <WeakSpotsPage isActive={activeTab === 'weakspots'} onNotify={notify} />
                </div>
              </>
            )}
          </>
        )}
      </main>

      <SoundDock />

      <OwnerLoginModal
        isOpen={loginModalOpen}
        onClose={() => setLoginModalOpen(false)}
        onUnlocked={handleUnlocked}
      />
    </div>
  );
}
