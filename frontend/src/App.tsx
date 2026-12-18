import { Fragment, Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Compass,
  Home,
  Lock,
  LogOut,
  Mic,
  Target,
} from 'lucide-react';
import { audioPlayback } from './api/audioPlayback';
import { api, getFriendlyErrorMessage } from './api/client';
import { AnimatedEllipsisText } from './components/AnimatedEllipsisText';
import { LivingBlueprintBackdrop } from './components/LivingBlueprintBackdrop';
import {
  NotificationDock,
  type AppNotification,
  type NotificationVariant,
} from './components/NotificationDock';
import { SoundDock } from './components/SoundDock';
import { StudioCursor } from './components/StudioCursor';
import { StudioFooter } from './components/StudioFooter';
import { StudioTooltip } from './components/StudioTooltip';
import { I18nContext } from './i18n/I18nContext';
import { getDictionary } from './i18n/translations';
import { HomePage } from './pages/HomePage';
import { StudioPage } from './pages/StudioPage';
import type { AppTab, AuthMeResponse, StudioMode, TopicDto, UiLang } from './types/api';

// Code-split Guide and Owner-only views so initial /conversation startup bundle stays razor-thin.
const GuidePage = lazy(() =>
  import('./pages/GuidePage').then((mod) => ({ default: mod.GuidePage })),
);
const TopicsPage = lazy(() =>
  import('./pages/TopicsPage').then((mod) => ({ default: mod.TopicsPage })),
);
const WeakSpotsPage = lazy(() =>
  import('./pages/WeakSpotsPage').then((mod) => ({ default: mod.WeakSpotsPage })),
);
const OwnerLoginModal = lazy(() =>
  import('./components/OwnerLoginModal').then((mod) => ({ default: mod.OwnerLoginModal })),
);

const SITE_ORIGIN = 'https://habla.com.pl';

function setMetaContent(selector: string, content: string): void {
  const el = document.querySelector<HTMLMetaElement>(selector);
  if (el) {
    el.content = content;
  }
}

interface TabConfig {
  id: AppTab;
  path: string;
  aliases: readonly string[];
  labelKey: 'home' | 'studio' | 'guide' | 'materials' | 'weakSpots';
  icon: typeof Home;
  ownerOnly?: boolean;
}

const DEMO_LANG_STORAGE_KEY = 'habla_demo_lang_v1';

// Universal permanent English URLs with legacy alias resolution so old bookmarks and deep links keep working seamlessly.
const NAV_TABS: readonly TabConfig[] = [
  { id: 'home', path: '/', aliases: ['/home', '/start'], labelKey: 'home', icon: Home },
  {
    id: 'studio',
    path: '/studio',
    aliases: ['/conversation', '/practice', '/roleplay', '/talk', '/voice-drill', '/drill'],
    labelKey: 'studio',
    icon: Mic,
  },
  { id: 'guide', path: '/guide', aliases: ['/teoria', '/sciagawka', '/cheat-sheet', '/grammar'], labelKey: 'guide', icon: Compass },
  { id: 'topics', path: '/materials', aliases: ['/materialy', '/topics'], labelKey: 'materials', icon: BookOpen, ownerOnly: true },
  { id: 'weakspots', path: '/weak-spots', aliases: ['/slabe-punkty', '/weakspots', '/wtopy'], labelKey: 'weakSpots', icon: Target, ownerOnly: true },
];

const DRILL_DEEP_LINKS = new Set(['/practice', '/voice-drill', '/drill']);

function getTabConfig(tab: AppTab): TabConfig {
  return NAV_TABS.find((item) => item.id === tab) ?? NAV_TABS[0];
}

function resolveRouteFromPath(pathname: string): { tab: AppTab; studioMode?: StudioMode } {
  const normalized = pathname.replace(/\/+$/, '').toLowerCase() || '/';
  const matched = NAV_TABS.find((item) => item.path === normalized || item.aliases.includes(normalized));
  if (!matched) {
    return { tab: 'home' };
  }
  if (matched.id === 'studio') {
    return { tab: 'studio', studioMode: DRILL_DEEP_LINKS.has(normalized) ? 'drill' : 'roleplay' };
  }
  return { tab: matched.id };
}

function loadInitialDemoLang(): UiLang {
  try {
    const saved = localStorage.getItem(DEMO_LANG_STORAGE_KEY);
    if (saved === 'pl' || saved === 'en') {
      return saved;
    }
  } catch {
    // Ignore storage access errors cleanly.
  }

  if (typeof navigator !== 'undefined' && navigator.language) {
    return navigator.language.toLowerCase().startsWith('pl') ? 'pl' : 'en';
  }

  return 'pl';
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

// Open-canvas studio shell with permanent English URLs, dynamic localized tab titles, Demo PL/EN toggle, and Owner isolation.
export function App() {
  const [activeTab, setActiveTab] = useState<AppTab>(() => resolveRouteFromPath(window.location.pathname).tab);
  const [studioMode, setStudioMode] = useState<StudioMode>(
    () => resolveRouteFromPath(window.location.pathname).studioMode ?? 'roleplay',
  );
  const [guideLoaded, setGuideLoaded] = useState<boolean>(
    () => resolveRouteFromPath(window.location.pathname).tab === 'guide',
  );
  const [demoLang, setDemoLangState] = useState<UiLang>(() => loadInitialDemoLang());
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

  // Hard isolation: Owner Vault is always Polish; Public Sandbox follows the user's PL/EN toggle.
  const effectiveLang: UiLang = auth.isOwner ? 'pl' : demoLang;
  const t = useMemo(() => getDictionary(effectiveLang), [effectiveLang]);

  const setDemoLang = useCallback((nextLang: UiLang) => {
    setDemoLangState(nextLang);
    try {
      localStorage.setItem(DEMO_LANG_STORAGE_KEY, nextLang);
    } catch {
      // Ignore storage write errors cleanly.
    }
  }, []);

  const i18nValue = useMemo(
    () => ({ lang: effectiveLang, t }),
    [effectiveLang, t],
  );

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

  const navigateToTab = useCallback((nextTab: AppTab, replace = false, nextStudioMode?: StudioMode) => {
    const targetPath = getTabConfig(nextTab).path;
    if (window.location.pathname !== targetPath) {
      if (replace) {
        window.history.replaceState(null, '', targetPath);
      } else {
        window.history.pushState(null, '', targetPath);
      }
    }
    if (nextTab === 'studio' && nextStudioMode) {
      setStudioMode(nextStudioMode);
    }
    setActiveTab(nextTab);
    if (nextTab === 'guide') {
      setGuideLoaded(true);
    }
  }, []);

  useEffect(() => {
    const timers = toastTimersRef.current;
    return () => {
      timers.forEach((timerId) => window.clearTimeout(timerId));
      timers.clear();
    };
  }, []);

  // Sync browser tab title, <html lang>, canonical URL, and SEO/Open Graph meta tags per route and language.
  useEffect(() => {
    const config = getTabConfig(activeTab);
    const nextTitle = `Habla | ${t.nav[config.labelKey]}`;
    document.title = nextTitle;
    document.documentElement.lang = effectiveLang;

    const seoDescription =
      activeTab === 'home'
        ? t.seo.homeDesc
        : activeTab === 'studio'
          ? studioMode === 'drill'
            ? t.seo.practiceDesc
            : t.seo.studioDesc
          : activeTab === 'guide'
            ? t.seo.guideDesc
            : activeTab === 'topics'
              ? t.seo.materialsDesc
              : t.seo.weakSpotsDesc;
    const canonicalUrl = `${SITE_ORIGIN}${config.path}`;

    setMetaContent('meta[name="description"]', seoDescription);
    setMetaContent('meta[property="og:title"]', nextTitle);
    setMetaContent('meta[property="og:description"]', seoDescription);
    setMetaContent('meta[property="og:url"]', canonicalUrl);
    setMetaContent('meta[name="twitter:title"]', nextTitle);
    setMetaContent('meta[name="twitter:description"]', seoDescription);

    const canonicalLink = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (canonicalLink) {
      canonicalLink.href = canonicalUrl;
    }

    if (window.location.pathname !== config.path) {
      window.history.replaceState(null, '', config.path);
    }
  }, [activeTab, effectiveLang, studioMode, t]);

  // Support browser Back/Forward navigation cleanly with Owner-route guard.
  useEffect(() => {
    const handlePopState = () => {
      audioPlayback.stop();
      const resolved = resolveRouteFromPath(window.location.pathname);
      const config = getTabConfig(resolved.tab);
      if (config.ownerOnly && !auth.isOwner) {
        navigateToTab('home', true);
      } else {
        if (resolved.studioMode) {
          setStudioMode(resolved.studioMode);
        }
        if (resolved.tab === 'guide') {
          setGuideLoaded(true);
        }
        setActiveTab(resolved.tab);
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
    const list = await api.getTopics(effectiveLang);
    setTopics(list);
  }, [effectiveLang]);

  const bootstrap = useCallback(
    async (langOverride?: UiLang) => {
      try {
        const speculativeLang: UiLang = langOverride ?? demoLang;
        // Fire auth check and initial topic fetch in parallel to shave one full network RTT off startup.
        const [me, initialTopics] = await Promise.all([
          api.getAuthMe(),
          api.getTopics(speculativeLang),
        ]);
        const targetLang: UiLang = me.isOwner ? 'pl' : speculativeLang;
        const topicList =
          targetLang === speculativeLang ? initialTopics : await api.getTopics(targetLang);
        setAuth(me);
        setTopics(topicList);
        if (!me.isOwner && getTabConfig(resolveRouteFromPath(window.location.pathname).tab).ownerOnly) {
          navigateToTab('home', true);
        }
      } catch (err) {
        notify(getFriendlyErrorMessage(err, effectiveLang), 'error');
      } finally {
        setLoadingBootstrap(false);
      }
    },
    [demoLang, effectiveLang, navigateToTab, notify],
  );

  const hasBootstrappedRef = useRef(false);

  useEffect(() => {
    if (hasBootstrappedRef.current) {
      return;
    }
    hasBootstrappedRef.current = true;
    void bootstrap();
  }, [bootstrap]);

  const handleToggleDemoLang = async () => {
    if (auth.isOwner) {
      return;
    }
    const nextLang: UiLang = demoLang === 'pl' ? 'en' : 'pl';
    setDemoLang(nextLang);
    try {
      const localizedTopics = await api.getTopics(nextLang);
      setTopics(localizedTopics);
    } catch (err) {
      notify(getFriendlyErrorMessage(err, nextLang), 'error');
    }
  };

  const handleTabChange = (nextTab: AppTab, nextStudioMode?: StudioMode) => {
    audioPlayback.stop();
    navigateToTab(nextTab, false, nextStudioMode);
    window.scrollTo(0, 0);
  };

  const handleUnlocked = async () => {
    clearEphemeralSessionStorage();
    await bootstrap('pl');
    setAuthRevision((prev) => prev + 1);
    notify(getDictionary('pl').nav.unlockedNotice, 'success');
  };

  const handleLogout = async () => {
    try {
      await api.logoutOwner();
      clearEphemeralSessionStorage();
      if (getTabConfig(activeTab).ownerOnly) {
        navigateToTab('home', true);
      }
      await bootstrap(demoLang);
      setAuthRevision((prev) => prev + 1);
      notify(getDictionary(demoLang).nav.loggedOutNotice, 'info');
    } catch (err) {
      notify(getFriendlyErrorMessage(err, effectiveLang), 'error');
    }
  };

  const visibleNavItems = NAV_TABS.filter((item) => !item.ownerOnly || auth.isOwner);

  return (
    <I18nContext.Provider value={i18nValue}>
      <div className="relative flex min-h-dvh flex-col">
        {/* Keyboard accessibility skip link moving focus cleanly without mutating SPA URL hash */}
        <button
          type="button"
          onClick={() => {
            const mainEl = document.getElementById('main-content');
            mainEl?.focus();
            mainEl?.scrollIntoView({ behavior: 'smooth' });
          }}
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-90 focus:rounded-xl focus:bg-ink focus:px-4 focus:py-2 focus:text-xs focus:font-medium focus:text-white focus:shadow-lg"
        >
          {t.a11y.skipToContent}
        </button>

        {/* Lightweight GPU ring-only cursor and whisper-soft ambient background aura */}
        <StudioCursor />

        {/* Lightweight vector Canvas 2D acoustic blueprint backdrop with water-surface cursor ripples and subtle idle signals */}
        <LivingBlueprintBackdrop />

        {/* Sticky editorial studio navbar with delicate Vice center filament */}
        <header className="sticky top-0 z-30 border-b border-hairline bg-white/98">
          <div className="relative mx-auto flex w-full max-w-5xl items-center justify-between gap-2 px-3.5 py-2 sm:gap-3 sm:px-6 sm:py-2.5">
            <span
              className="pointer-events-none absolute bottom-0 left-1/2 hidden h-px w-48 -translate-x-1/2 bg-linear-to-r from-transparent via-vice-pink/35 to-transparent md:block"
              aria-hidden="true"
            />

            {/* Brand lockup — returns to Start (/) or smooth-scrolls to top when already on Start */}
            <button
              type="button"
              onClick={() => {
                if (activeTab === 'home') {
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                } else {
                  handleTabChange('home');
                }
              }}
              className="group flex shrink-0 items-center gap-2 rounded-lg text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-vice-pink/50 sm:gap-2.5"
            >
              <img
                src="/logo.webp"
                alt={t.a11y.logoAlt}
                width={34}
                height={34}
                decoding="async"
                className="h-7 w-7 shrink-0 object-contain transition-transform duration-300 group-hover:scale-105 sm:h-8.5 sm:w-8.5"
              />
              <span className="habla-wordmark pr-1 text-[21px] leading-none tracking-normal select-none sm:text-[26px]">
                Habla
              </span>
            </button>

            {/* Desktop diagonal-slash navigation */}
            <nav className="hidden items-center gap-0.5 md:flex" aria-label={t.nav.appModesAria}>
              {visibleNavItems.map((item, idx) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <Fragment key={item.id}>
                    {idx > 0 && <span className="studio-nav-slash mx-1.5" aria-hidden="true" />}
                    <button
                      type="button"
                      data-active={isActive}
                      aria-current={isActive ? 'page' : undefined}
                      onClick={() => handleTabChange(item.id)}
                      className="studio-nav-tab inline-flex shrink-0 items-center gap-1.5 px-3 py-2 text-[13px] font-medium whitespace-nowrap text-ink-subtle"
                    >
                      <Icon
                        className={`h-3.5 w-3.5 transition-colors duration-200 ${isActive ? 'text-vice-pink' : ''}`}
                        aria-hidden="true"
                      />
                      <span>{t.nav[item.labelKey]}</span>
                    </button>
                  </Fragment>
                );
              })}
            </nav>

            {/* Right controls: inline mobile audio toggle + Owner capsule OR joined Demo PL/EN capsule */}
            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              <SoundDock variant="navbar" />

              {auth.isOwner ? (
                <div className="studio-access-capsule inline-flex h-7 items-center overflow-hidden rounded-full sm:h-8">
                  <StudioTooltip
                    heading={t.tooltips.ownerCapsuleHeading}
                    content={t.tooltips.ownerCapsuleBody}
                    preferredSide="bottom"
                  >
                    <div className="inline-flex h-full items-center gap-1.5 pr-2 pl-3 sm:gap-2 sm:pr-2.5 sm:pl-3.5">
                      <span className="h-1.5 w-1.5 rounded-full vice-gradient-flow" aria-hidden="true" />
                      <span className="font-mono text-[10px] font-medium tracking-wider uppercase text-white sm:text-[11px]">
                        {t.nav.ownerBadge}
                      </span>
                    </div>
                  </StudioTooltip>
                  <span
                    className="mx-0.5 inline-block h-3.5 w-px shrink-0 rotate-22 bg-linear-to-b from-transparent via-zinc-500 to-transparent sm:h-4"
                    aria-hidden="true"
                  />
                  <StudioTooltip content={t.tooltips.logoutBody} preferredSide="bottom">
                    <button
                      type="button"
                      onClick={() => void handleLogout()}
                      aria-label={t.nav.logoutTitle}
                      className="inline-flex h-full items-center justify-center px-2.5 text-zinc-400 transition-all duration-200 hover:scale-110 hover:text-vice-pink active:scale-95"
                    >
                      <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </StudioTooltip>
                </div>
              ) : (
                <div className="studio-access-capsule inline-flex h-7 items-center overflow-hidden rounded-full sm:h-8">
                  <StudioTooltip
                    heading={t.tooltips.langSwitchHeading}
                    content={t.tooltips.langSwitchBody}
                    preferredSide="bottom"
                  >
                    <button
                      type="button"
                      onClick={() => void handleToggleDemoLang()}
                      aria-label={t.nav.switchLangTitle}
                      className="group inline-flex h-full items-center gap-1 pr-1.5 pl-2.5 font-mono text-[10px] font-semibold tracking-wider transition-colors duration-200 sm:pr-2 sm:pl-3"
                    >
                      <span
                        className={
                          demoLang === 'pl'
                            ? 'vice-gradient-text-flow'
                            : 'text-zinc-500 transition-colors duration-200 group-hover:text-white'
                        }
                      >
                        PL
                      </span>
                      <span
                        className="text-zinc-600 transition-colors duration-200 group-hover:text-zinc-400"
                        aria-hidden="true"
                      >
                        /
                      </span>
                      <span
                        className={
                          demoLang === 'en'
                            ? 'vice-gradient-text-flow'
                            : 'text-zinc-500 transition-colors duration-200 group-hover:text-white'
                        }
                      >
                        EN
                      </span>
                    </button>
                  </StudioTooltip>
                  <span
                    className="mx-0.5 inline-block h-3.5 w-px shrink-0 rotate-22 bg-linear-to-b from-transparent via-zinc-500 to-transparent sm:h-4"
                    aria-hidden="true"
                  />
                  <StudioTooltip
                    heading={t.tooltips.demoCapsuleHeading}
                    content={t.tooltips.demoCapsuleBody(auth.sandboxMaxTurns)}
                    preferredSide="bottom"
                  >
                    <button
                      type="button"
                      onClick={() => setLoginModalOpen(true)}
                      aria-label={t.nav.demoUnlockTitle}
                      className="group inline-flex h-full items-center gap-1.5 pr-3 pl-2 font-mono text-[10px] font-medium tracking-wide text-zinc-200 transition-colors duration-200 hover:text-white sm:gap-2 sm:pr-3.5 sm:pl-2.5 sm:text-[11px]"
                    >
                      <Lock
                        className="h-3 w-3 shrink-0 text-vice-pink transition-all duration-200 group-hover:scale-110 group-hover:text-vice-orange"
                        aria-hidden="true"
                      />
                      <span className="hidden sm:inline">
                        {auth.sandboxAvailable
                          ? t.nav.demoTurns(auth.sandboxRemainingTurns, auth.sandboxMaxTurns)
                          : t.nav.demoLimitReached}
                      </span>
                      <span className="tabular-nums sm:hidden">
                        {auth.sandboxAvailable
                          ? `${auth.sandboxRemainingTurns}/${auth.sandboxMaxTurns}`
                          : '0/0'}
                      </span>
                    </button>
                  </StudioTooltip>
                </div>
              )}
            </div>
          </div>

          {/* Centered mobile diagonal-slash navigation row with hidden horizontal scrollbar */}
          <nav
            className="no-scrollbar mx-auto w-full max-w-5xl overflow-x-auto border-t border-surface-soft px-1.5 md:hidden"
            aria-label={t.nav.appModesMobileAria}
          >
            <div className="mx-auto flex w-max min-w-full items-center justify-center gap-0.5 px-1.5">
              {visibleNavItems.map((item, idx) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <Fragment key={item.id}>
                    {idx > 0 && <span className="studio-nav-slash mx-0.5" aria-hidden="true" />}
                    <button
                      type="button"
                      data-active={isActive}
                      aria-current={isActive ? 'page' : undefined}
                      onClick={() => handleTabChange(item.id)}
                      className="studio-nav-tab inline-flex shrink-0 items-center gap-1.5 px-2 py-2.5 text-xs font-medium text-ink-subtle sm:px-2.5"
                    >
                      <Icon className={`h-3.5 w-3.5 ${isActive ? 'text-vice-pink' : ''}`} aria-hidden="true" />
                      <span>{t.nav[item.labelKey]}</span>
                    </button>
                  </Fragment>
                );
              })}
            </div>
          </nav>
        </header>

        {/* Global centered floating notification dock (zero layout shift) */}
        <NotificationDock notifications={notifications} onDismiss={dismissNotification} />

        {/* Full-bleed workspace for Start (/), Studio (/studio), and Guide (/guide); Owner vault tabs share max-w-6xl */}
        <main id="main-content" tabIndex={-1} className="w-full flex-1 focus:outline-none">
          <div className={activeTab === 'home' ? 'studio-blur-reveal block' : 'hidden'}>
            <HomePage
              isActive={activeTab === 'home'}
              isOwner={auth.isOwner}
              onNavigate={handleTabChange}
              onOpenLogin={() => setLoginModalOpen(true)}
            />
          </div>

          {!loadingBootstrap && (
            <div className={activeTab === 'studio' ? 'studio-blur-reveal block' : 'hidden'}>
              <StudioPage
                key={`studio-${authRevision}`}
                mode={studioMode}
                onModeChange={setStudioMode}
                topics={topics}
                isActive={activeTab === 'studio'}
                isOwner={auth.isOwner}
                sandboxAvailable={auth.sandboxAvailable}
                isModalOpen={loginModalOpen}
                onRefreshAuth={refreshAuth}
                onNotify={notify}
              />
            </div>
          )}

          <div
            className={
              activeTab === 'home' || (activeTab === 'studio' && !loadingBootstrap)
                ? 'hidden'
                : activeTab === 'guide' && !loadingBootstrap
                  ? 'w-full'
                  : 'mx-auto w-full max-w-6xl px-3.5 pt-4 pb-10 sm:px-6 sm:pt-6 sm:pb-16'
            }
          >
            {loadingBootstrap ? (
                <div
                  role="status"
                  aria-live="polite"
                  className="flex min-h-[60vh] flex-col items-center justify-center gap-3 text-xs text-ink-subtle"
                >
                  <span className="h-9 w-9 animate-spin rounded-full border-2 border-hairline border-t-vice-pink" aria-hidden="true" />
                  <span className="font-mono uppercase tracking-[0.16em]">
                    <AnimatedEllipsisText text={t.nav.loading} />
                  </span>
                </div>
              ) : (
                <>
                  <Suspense
                    fallback={
                      <div
                        role="status"
                        aria-live="polite"
                        className="flex min-h-[40vh] flex-col items-center justify-center gap-3 text-xs text-ink-subtle"
                      >
                        <span className="h-8 w-8 animate-spin rounded-full border-2 border-hairline border-t-vice-pink" aria-hidden="true" />
                        <span className="font-mono uppercase tracking-[0.16em]">
                          <AnimatedEllipsisText text={t.nav.loading} />
                        </span>
                      </div>
                    }
                  >
                    {guideLoaded && (
                      <div className={activeTab === 'guide' ? 'studio-blur-reveal block' : 'hidden'}>
                        <GuidePage
                          isActive={activeTab === 'guide'}
                          isOwner={auth.isOwner}
                          sandboxAvailable={auth.sandboxAvailable}
                          onRefreshAuth={refreshAuth}
                          onNotify={notify}
                        />
                      </div>
                    )}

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
                  </Suspense>
                </>
              )}
          </div>
        </main>

        <StudioFooter />

        <SoundDock />

        {loginModalOpen && (
          <Suspense fallback={null}>
            <OwnerLoginModal
              isOpen={loginModalOpen}
              onClose={() => setLoginModalOpen(false)}
              onUnlocked={handleUnlocked}
            />
          </Suspense>
        )}
      </div>
    </I18nContext.Provider>
  );
}
