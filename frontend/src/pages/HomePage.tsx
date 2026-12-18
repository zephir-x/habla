import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import {
  ArrowDown,
  ArrowRight,
  CheckCircle2,
  Circle,
  Clock,
  FileText,
  Lock,
  MessageSquare,
  Mic,
  Play,
  Sparkles,
  Volume2,
  Zap,
} from 'lucide-react';
import { MascotAvatar } from '../components/MascotAvatar';
import { useI18n } from '../i18n/I18nContext';
import type { AppTab, StudioMode } from '../types/api';

interface HomePageProps {
  isActive: boolean;
  isOwner: boolean;
  onNavigate: (tab: AppTab, studioMode?: StudioMode) => void;
  onOpenLogin: () => void;
}

const CHAPTER_IDS = ['home-ch-01', 'home-ch-02', 'home-ch-03', 'home-ch-04'] as const;
type ChapterId = (typeof CHAPTER_IDS)[number];

interface CurtainPillar {
  h: number;
  w: number;
}

interface ChapterStep {
  readonly num: string;
  readonly title: string;
  readonly desc: string;
}

// Sculpted unequal drip/equalizer pillars (strong height contrast 0.16..1.0 + varied widths) inspired by organic ink curtains.
const CURTAIN_PILLARS: readonly CurtainPillar[] = [
  { h: 0.82, w: 1.1 }, { h: 0.24, w: 0.7 }, { h: 0.56, w: 0.9 }, { h: 0.96, w: 1.2 },
  { h: 0.18, w: 0.65 }, { h: 0.68, w: 1.0 }, { h: 0.34, w: 0.75 }, { h: 0.9, w: 1.15 },
  { h: 0.22, w: 0.65 }, { h: 0.52, w: 0.9 }, { h: 0.86, w: 1.1 }, { h: 0.16, w: 0.6 },
  { h: 0.74, w: 1.05 }, { h: 0.38, w: 0.8 }, { h: 1.0, w: 1.25 }, { h: 0.26, w: 0.7 },
  { h: 0.64, w: 0.95 }, { h: 0.18, w: 0.65 }, { h: 0.88, w: 1.15 }, { h: 0.42, w: 0.8 },
  { h: 0.76, w: 1.0 }, { h: 0.2, w: 0.65 }, { h: 0.58, w: 0.95 }, { h: 0.94, w: 1.2 },
  { h: 0.28, w: 0.7 }, { h: 0.72, w: 1.0 }, { h: 0.32, w: 0.75 }, { h: 0.84, w: 1.1 },
];

const REVERSED_CURTAIN_PILLARS = [...CURTAIN_PILLARS].reverse();

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

// Scroll-reactive acoustic drip divider; gaps remain click-through (light ring) while each pillar triggers dark-surface ring inversion.
function AcousticCurtain({
  direction,
  curtainRef,
  pillars,
}: {
  direction: 'up' | 'down';
  curtainRef: RefObject<HTMLDivElement | null>;
  pillars: readonly CurtainPillar[];
}) {
  const isUp = direction === 'up';
  const minScale = isUp ? 0.12 : 0.14;
  return (
    <div
      ref={curtainRef}
      className={`pointer-events-none relative flex w-full overflow-hidden select-none ${
        isUp ? '-mb-0.5 h-16 items-end sm:h-32' : '-mt-0.5 h-18 items-start sm:h-34'
      }`}
      style={{ ['--curtain-shift' as string]: '0' }}
      aria-hidden="true"
    >
      {pillars.map((pillar, idx) => {
        const factor = (idx % 2 === 0 ? 0.16 : -0.16) * (isUp ? 1 : -1);
        return (
          <span
            key={idx}
            data-surface="dark"
            className={`pointer-events-auto h-full bg-ink ${isUp ? 'rounded-t-[999px]' : 'rounded-b-[999px]'} ${
              idx % 2 === 1 ? 'hidden sm:block' : 'block'
            }`}
            style={{
              flexGrow: pillar.w,
              flexBasis: 0,
              transformOrigin: isUp ? 'bottom' : 'top',
              transform: `scaleY(clamp(${minScale}, calc(${pillar.h} + var(--curtain-shift) * ${factor}), 1))`,
            }}
          />
        );
      })}
    </div>
  );
}

// Shared editorial chapter header, oversized background numeral, and borderless numbered step rail across all 4 Home chapters.
function ChapterCopy({
  num,
  eyebrow,
  title,
  steps,
  dark = false,
  className = '',
  children,
}: {
  num: string;
  eyebrow: string;
  title: string;
  steps: readonly ChapterStep[];
  dark?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div data-home-reveal className={`home-reveal space-y-6 ${className}`}>
      <div className="flex items-end justify-between gap-4">
        <div className="space-y-2">
          <span
            className={`block font-mono text-[10px] font-semibold tracking-[0.18em] uppercase ${
              dark ? 'text-zinc-400' : 'text-ink-subtle'
            }`}
          >
            {eyebrow}
          </span>
          <h2
            className={`font-display text-2xl leading-tight font-bold tracking-tight text-balance sm:text-4xl ${
              dark ? 'text-white' : 'text-ink'
            }`}
          >
            {title}
          </h2>
        </div>
        <span
          className={`font-display text-6xl leading-none font-bold tracking-tighter select-none sm:text-7xl ${
            dark ? 'text-white/10' : 'text-ink/7'
          }`}
          aria-hidden="true"
        >
          {num}
        </span>
      </div>

      <div className="space-y-5 pt-2">
        {steps.map((step) => (
          <div key={step.num} className={`${dark ? 'editorial-rail-dark' : 'editorial-rail'} space-y-1`}>
            <div className="flex items-baseline gap-2.5">
              <span className="font-mono text-[11px] font-semibold tracking-[0.14em] whitespace-nowrap vice-gradient-text">
                {step.num}
              </span>
              <h3 className={`font-display text-base font-semibold ${dark ? 'text-white' : 'text-ink'}`}>
                {step.title}
              </h3>
            </div>
            <p className={`text-sm leading-relaxed text-pretty ${dark ? 'text-zinc-400' : 'text-ink-muted'}`}>
              {step.desc}
            </p>
          </div>
        ))}
      </div>

      {children}
    </div>
  );
}

function ChapterActionLink({
  label,
  onClick,
  dark = false,
  muted = false,
}: {
  label: string;
  onClick: () => void;
  dark?: boolean;
  muted?: boolean;
}) {
  const tone = dark
    ? 'border-white font-semibold text-white hover:border-vice-pink hover:text-vice-pink'
    : muted
      ? 'border-hairline-strong font-medium text-ink-muted hover:border-ink hover:text-ink'
      : 'border-ink font-semibold text-ink hover:border-vice-pink hover:text-vice-pink';
  return (
    <button
      type="button"
      onClick={onClick}
      className={`group inline-flex items-center gap-2 border-b pb-1 text-sm whitespace-nowrap transition-colors duration-200 ${tone}`}
    >
      <span>{label}</span>
      <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" aria-hidden="true" />
    </button>
  );
}

// Full-bleed editorial landing page (Start / /) with sculpted acoustic drip curtains, marquee, centered scroll-lit manifesto, and alternating chapters.
export function HomePage({ isActive, isOwner, onNavigate, onOpenLogin }: HomePageProps) {
  const { t } = useI18n();
  const [heroCtaHovered, setHeroCtaHovered] = useState(false);
  const [activeChapter, setActiveChapter] = useState<ChapterId>('home-ch-01');
  const [showRail, setShowRail] = useState(false);
  const [railOnDark, setRailOnDark] = useState(false);
  const [scrolledPastCue, setScrolledPastCue] = useState(false);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const heroRef = useRef<HTMLElement | null>(null);
  const manifestoRef = useRef<HTMLElement | null>(null);
  const splitRef = useRef<HTMLElement | null>(null);
  const curtainTopRef = useRef<HTMLDivElement | null>(null);
  const curtainBottomRef = useRef<HTMLDivElement | null>(null);
  const manifestoWordRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const parallaxRefs = useRef<(HTMLDivElement | null)[]>([]);
  const chapterRefs = useRef<Record<ChapterId, HTMLElement | null>>({
    'home-ch-01': null,
    'home-ch-02': null,
    'home-ch-03': null,
    'home-ch-04': null,
  });

  // Keep the closing gradient highlight as a single unbroken phrase so it shares one gradient and never splits onto two lines.
  const manifestoTokens = useMemo(() => {
    const leadWords = t.home.manifestoLead.trim().split(/\s+/);
    return [
      ...leadWords.map((word) => ({ word, highlight: false })),
      { word: t.home.manifestoHighlight.trim(), highlight: true },
    ];
  }, [t.home.manifestoHighlight, t.home.manifestoLead]);

  // One-shot GPU-only scroll reveal for chapter text and visual mockups (opacity + translate3d, zero clip-path repaint).
  useEffect(() => {
    const root = rootRef.current;
    if (!isActive || !root) {
      return;
    }

    const targets = Array.from(root.querySelectorAll<HTMLElement>('[data-home-reveal]'));
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || typeof IntersectionObserver === 'undefined') {
      targets.forEach((el) => {
        el.dataset.visible = 'true';
      });
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            (entry.target as HTMLElement).dataset.visible = 'true';
            observer.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.12, rootMargin: '0px 0px -4% 0px' },
    );

    targets.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [isActive]);

  // Single passive rAF-throttled scroll driver; skips expensive per-frame scroll effects on compact mobile viewports for silky 60fps scrolling.
  useEffect(() => {
    if (!isActive) {
      return;
    }

    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let rafId: number | null = null;
    let lastManifestoP = -1;
    let lastShowRail = false;
    let lastRailOnDark = false;
    let lastScrolledCue = false;
    let lastChapter: ChapterId = 'home-ch-01';

    const setAllManifestoWordsLit = () => {
      for (let i = 0; i < manifestoTokens.length; i++) {
        const span = manifestoWordRefs.current[i];
        if (span) {
          span.style.opacity = '1';
        }
      }
      lastManifestoP = 1;
    };

    const update = () => {
      rafId = null;
      const vw = window.innerWidth;
      const vh = window.innerHeight || 1;
      const isCompact = vw < 768;
      const isDesktop = vw >= 1024;
      const scrollY = window.scrollY;

      const cueHidden = scrollY > 70;
      if (cueHidden !== lastScrolledCue) {
        lastScrolledCue = cueHidden;
        setScrolledPastCue(cueHidden);
      }

      if (prefersReduced || isCompact) {
        // Keep mobile touch scrolling completely free of per-frame inline style mutations on curtains, words, and parallax.
        if (lastManifestoP !== 1) {
          setAllManifestoWordsLit();
        }
        if (lastShowRail) {
          lastShowRail = false;
          setShowRail(false);
        }
        for (let i = 0; i < parallaxRefs.current.length; i++) {
          const el = parallaxRefs.current[i];
          if (el && el.style.transform) {
            el.style.transform = '';
          }
        }
        return;
      }

      const heroEl = heroRef.current;
      const railVisible = heroEl ? heroEl.getBoundingClientRect().bottom < vh * 0.55 : scrollY > vh * 0.45;
      if (railVisible !== lastShowRail) {
        lastShowRail = railVisible;
        setShowRail(railVisible);
      }

      const mid = vh * 0.48;
      let currentChapter: ChapterId = lastChapter;
      for (const id of CHAPTER_IDS) {
        const el = chapterRefs.current[id];
        if (!el) {
          continue;
        }
        const rect = el.getBoundingClientRect();
        if (rect.top <= mid && rect.bottom >= mid * 0.25) {
          currentChapter = id;
        }
      }
      if (currentChapter !== lastChapter) {
        lastChapter = currentChapter;
        setActiveChapter(currentChapter);
      }

      // Flip right-edge timeline rail contrast cleanly over dark obsidian sections (including the dark right half of the 50/50 split).
      const manifestoRect = manifestoRef.current?.getBoundingClientRect();
      const ch2Rect = chapterRefs.current['home-ch-02']?.getBoundingClientRect();
      const splitRect = splitRef.current?.getBoundingClientRect();
      const overDark = Boolean(
        (manifestoRect && manifestoRect.top <= mid && manifestoRect.bottom >= mid) ||
          (ch2Rect && ch2Rect.top <= mid && ch2Rect.bottom >= mid) ||
          (splitRect && splitRect.top <= mid && splitRect.bottom >= mid),
      );
      if (overDark !== lastRailOnDark) {
        lastRailOnDark = overDark;
        setRailOnDark(overDark);
      }

      // Word-by-word scroll-lit manifesto on desktop/tablet.
      if (manifestoRect) {
        const progress = clamp01((vh * 0.84 - manifestoRect.top) / Math.max(1, manifestoRect.height * 0.62));
        if (Math.abs(progress - lastManifestoP) > 0.004) {
          lastManifestoP = progress;
          const total = Math.max(1, manifestoTokens.length);
          for (let i = 0; i < total; i++) {
            const span = manifestoWordRefs.current[i];
            if (!span) {
              continue;
            }
            const wordStart = (i / total) * 0.78;
            span.style.opacity = (0.2 + clamp01((progress - wordStart) / 0.22) * 0.8).toFixed(3);
          }
        }
      }

      // Scroll-linked subtle breathing on the sculpted acoustic drip curtains.
      const updateCurtain = (el: HTMLDivElement | null, invert: boolean) => {
        if (!el) {
          return;
        }
        const rect = el.getBoundingClientRect();
        if (rect.bottom < -40 || rect.top > vh + 40) {
          return;
        }
        const p = clamp01((vh - rect.top) / (vh + rect.height));
        el.style.setProperty('--curtain-shift', ((invert ? 1 - p : p) * 2 - 1).toFixed(3));
      };
      updateCurtain(curtainTopRef.current, false);
      updateCurtain(curtainBottomRef.current, true);

      // Gentle vertical parallax on chapter showcase frames (desktop only).
      for (let i = 0; i < parallaxRefs.current.length; i++) {
        const el = parallaxRefs.current[i];
        if (!el) {
          continue;
        }
        if (!isDesktop) {
          el.style.transform = '';
          continue;
        }
        const rect = el.getBoundingClientRect();
        if (rect.bottom < -60 || rect.top > vh + 60) {
          continue;
        }
        const centered = (rect.top + rect.height * 0.5 - vh * 0.5) / vh;
        el.style.transform = `translate3d(0, ${Math.max(-20, Math.min(20, centered * 28)).toFixed(1)}px, 0)`;
      }
    };

    const schedule = () => {
      if (rafId === null) {
        rafId = requestAnimationFrame(update);
      }
    };

    update();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule, { passive: true });
    return () => {
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
      }
    };
  }, [isActive, manifestoTokens]);

  const scrollToElement = (el: HTMLElement | null) => {
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div ref={rootRef} className="relative w-full overflow-x-clip">
      {/* Slim fixed vertical timeline rail on wide screens (auto-adapts light/dark contrast over obsidian bands) */}
      <aside
        aria-label={t.home.timelineAria}
        className={`fixed top-1/2 right-7 z-20 hidden -translate-y-1/2 flex-col items-center gap-2.5 transition-opacity duration-400 xl:flex ${
          showRail ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
      >
        {CHAPTER_IDS.map((id, idx) => {
          const num = `0${idx + 1}`;
          const active = activeChapter === id;
          return (
            <Fragment key={id}>
              {idx > 0 && (
                <span
                  className={`h-5 w-px transition-colors duration-300 ${
                    railOnDark ? 'bg-white/20' : 'bg-hairline-strong'
                  }`}
                  aria-hidden="true"
                />
              )}
              <button
                type="button"
                onClick={() => scrollToElement(chapterRefs.current[id])}
                aria-current={active ? 'location' : undefined}
                className="group flex flex-col items-center gap-1 focus:outline-none"
              >
                <span
                  className={`font-mono text-[10px] tracking-[0.14em] transition-colors duration-300 ${
                    active
                      ? railOnDark
                        ? 'font-semibold text-white'
                        : 'font-semibold text-ink'
                      : railOnDark
                        ? 'text-zinc-500 group-hover:text-zinc-200'
                        : 'text-ink-faint group-hover:text-ink'
                  }`}
                >
                  {num}
                </span>
                <span
                  className={`rounded-full transition-all duration-300 ${
                    active
                      ? 'h-2 w-2 vice-gradient-bg shadow-[0_0_10px_rgba(236,72,153,0.65)]'
                      : railOnDark
                        ? 'h-1 w-1 bg-white/30 group-hover:bg-white/70'
                        : 'h-1 w-1 bg-ink-icon group-hover:bg-ink'
                  }`}
                  aria-hidden="true"
                />
              </button>
            </Fragment>
          );
        })}
      </aside>

      {/* 0. HERO — Open light canvas with bold display typography and crisp 256px exact-divisor hero Lucia */}
      <section
        ref={heroRef}
        className="relative flex min-h-[calc(100dvh-104px)] flex-col justify-between px-4 pt-16 pb-6 sm:px-6 md:min-h-[calc(100dvh-64px)] md:pt-14 md:pb-8"
      >
        <div className="mx-auto my-auto grid w-full max-w-6xl items-center gap-10 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)] lg:gap-10">
          {/* Interactive Lucia scaled cleanly to 256x256 (512/2 exact divisor) on desktop */}
          <div className="order-1 flex flex-col items-center justify-center lg:order-2">
            <MascotAvatar state="idle" size="hero" interactive excited={heroCtaHovered} showGreeting />
            <div className="habla-wordmark mt-4 pr-1 text-3xl leading-none select-none sm:text-4xl">Lucia</div>
            <span className="mt-2 font-mono text-[10px] tracking-[0.16em] uppercase text-ink-faint">
              {t.home.heroLuciaCaption}
            </span>
          </div>

          {/* Bold editorial headline locked cleanly to 2 balanced lines in both PL and EN across all viewports */}
          <div className="order-2 flex flex-col items-center text-center lg:order-1 lg:items-start lg:text-left">
            <span className="inline-flex items-center gap-2 font-mono text-[10px] font-semibold tracking-[0.18em] uppercase text-ink-subtle sm:text-[11px]">
              <span className="h-1.5 w-1.5 rounded-full vice-gradient-bg" aria-hidden="true" />
              <span>{t.home.eyebrow}</span>
            </span>

            <h1 className="mt-4 font-display text-[clamp(1.6rem,6.4vw,3.15rem)] leading-[1.06] font-bold tracking-[-0.035em] text-ink lg:text-[clamp(2.35rem,3.5vw,3.35rem)]">
              <span className="block whitespace-nowrap">{t.home.heroLine1}</span>
              <span className="block whitespace-nowrap">
                {t.home.heroLine2Prefix}
                <span className="vice-gradient-text-flow">{t.home.heroLine2Accent}</span>
              </span>
            </h1>

            <p className="mt-5 max-w-xl text-sm leading-relaxed text-pretty text-ink-muted sm:text-base lg:text-[17px]">
              {t.home.heroSubtitle}
            </p>

            <div className="mt-8 flex w-full flex-col items-center gap-3 sm:w-auto sm:flex-row sm:gap-5">
              <button
                type="button"
                onClick={() => onNavigate('studio', 'roleplay')}
                onMouseEnter={() => setHeroCtaHovered(true)}
                onMouseLeave={() => setHeroCtaHovered(false)}
                onFocus={() => setHeroCtaHovered(true)}
                onBlur={() => setHeroCtaHovered(false)}
                className="studio-btn-primary inline-flex w-full items-center justify-center gap-2 px-7 py-3 text-sm sm:w-auto sm:px-8 sm:py-3.5"
              >
                <span>{t.home.heroPrimaryCta}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => scrollToElement(manifestoRef.current)}
                className="group inline-flex items-center gap-1.5 py-2 text-sm font-medium text-ink-muted transition-colors duration-200 hover:text-ink"
              >
                <span>{t.home.heroSecondaryCta}</span>
                <ArrowDown
                  className="h-3.5 w-3.5 text-ink-icon transition-transform duration-200 group-hover:translate-y-0.5 group-hover:text-vice-pink"
                  aria-hidden="true"
                />
              </button>
            </div>

            {/* Quiet borderless editorial spec strip anchoring the bottom of the hero left column */}
            <div className="mt-9 flex flex-wrap items-center justify-center gap-y-2 border-t border-hairline pt-4 font-mono text-[10.5px] font-medium tracking-[0.14em] uppercase text-ink-subtle lg:justify-start">
              {t.home.heroMeta.map((item, idx) => (
                <Fragment key={item}>
                  {idx > 0 && <span className="studio-nav-slash mx-3 h-3!" aria-hidden="true" />}
                  <span>{item}</span>
                </Fragment>
              ))}
            </div>
          </div>
        </div>

        {/* Quiet scroll cue fading out once the visitor starts scrolling */}
        <div
          className={`mt-6 flex flex-col items-center gap-1.5 transition-opacity duration-400 ${
            scrolledPastCue ? 'pointer-events-none opacity-0' : 'opacity-100'
          }`}
          aria-hidden="true"
        >
          <span className="font-mono text-[9.5px] tracking-[0.2em] uppercase text-ink-faint">{t.home.scrollCue}</span>
          <span className="home-scroll-cue h-5 w-px bg-linear-to-b from-ink-icon to-vice-pink" />
        </div>
      </section>

      {/* 1. SCULPTED UPWARD ACOUSTIC DRIP CURTAIN — Seamlessly bridged into the dark manifesto */}
      <AcousticCurtain direction="up" curtainRef={curtainTopRef} pillars={CURTAIN_PILLARS} />

      {/* 2. DARK OBSIDIAN MANIFESTO + KINETIC OUTLINE MARQUEE */}
      <section
        ref={manifestoRef}
        data-surface="dark"
        className="home-dark-atmosphere home-dark-bridged relative py-16 text-white sm:py-24"
      >
        {/* Full-bleed hollow outlined typography ticker */}
        <div className="home-marquee-wrap overflow-hidden border-y border-white/12 bg-ink/55 py-4 sm:py-6" aria-hidden="true">
          <div className="home-marquee-track items-center gap-8 sm:gap-12">
            {[0, 1].map((dup) => (
              <div key={dup} className="flex shrink-0 items-center gap-8 pr-8 sm:gap-12 sm:pr-12">
                {t.home.marqueeWords.map((item) => (
                  <Fragment key={`${dup}-${item.text}`}>
                    <span
                      className={`font-display text-4xl leading-none font-bold tracking-tight whitespace-nowrap uppercase sm:text-7xl lg:text-[86px] ${
                        item.accent ? 'vice-gradient-text' : 'home-marquee-outline'
                      }`}
                    >
                      {item.text}
                    </span>
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full vice-gradient-bg sm:h-3 sm:w-3" />
                  </Fragment>
                ))}
              </div>
            ))}
          </div>
        </div>

        {/* Centered editorial scroll-lit manifesto */}
        <div className="mx-auto mt-16 flex w-full max-w-4xl flex-col items-center px-4 text-center sm:mt-24 sm:px-6">
          <div className="flex items-center gap-3 font-mono text-[10px] font-semibold tracking-[0.22em] uppercase text-zinc-400">
            <span className="h-px w-8 bg-white/18" aria-hidden="true" />
            <span className="h-1.5 w-1.5 rounded-full bg-vice-pink" aria-hidden="true" />
            <span>{t.home.manifestoEyebrow}</span>
            <span className="h-px w-8 bg-white/18" aria-hidden="true" />
          </div>

          <p className="mt-7 font-display text-[clamp(1.3rem,5.8vw,1.75rem)] leading-[1.22] font-semibold tracking-tight text-balance sm:text-4xl lg:text-[48px]">
            {manifestoTokens.map((token, idx) => (
              <Fragment key={`${idx}-${token.word}`}>
                <span
                  ref={(el) => {
                    manifestoWordRefs.current[idx] = el;
                  }}
                  style={{ opacity: 0.25 }}
                  className={`inline-block transition-opacity duration-150 ${
                    token.highlight ? 'whitespace-nowrap vice-gradient-text-flow' : 'text-white'
                  }`}
                >
                  {token.word}
                </span>{' '}
              </Fragment>
            ))}
          </p>

          <p className="mt-7 max-w-xl text-sm leading-relaxed text-balance text-zinc-400 sm:text-base">
            {t.home.manifestoAside}
          </p>
        </div>
      </section>

      {/* SCULPTED DOWNWARD ACOUSTIC DRIP CURTAIN */}
      <AcousticCurtain direction="down" curtainRef={curtainBottomRef} pillars={REVERSED_CURTAIN_PILLARS} />

      {/* 3. CHAPTER 01 — CONVERSATION (Light transparent band, Text LEFT / Framed Showcase RIGHT) */}
      <section
        id="home-ch-01"
        ref={(el) => {
          chapterRefs.current['home-ch-01'] = el;
        }}
        className="scroll-mt-20 px-4 py-14 sm:px-6 sm:py-24"
      >
        <div className="mx-auto grid w-full max-w-6xl items-center gap-12 lg:grid-cols-12 lg:gap-14">
          <ChapterCopy
            num="01"
            eyebrow={t.home.ch1.eyebrow}
            title={t.home.ch1.title}
            steps={t.conversation.steps}
            className="lg:col-span-5"
          >
            <ChapterActionLink label={t.home.ch1.cta} onClick={() => onNavigate('studio', 'roleplay')} />
          </ChapterCopy>

          {/* Enlarged animated Vice-rimmed conversation preview */}
          <div className="lg:col-span-7">
            <div
              ref={(el) => {
                parallaxRefs.current[0] = el;
              }}
              className="will-change-transform"
            >
              <div
                data-home-reveal
                className="home-curtain-reveal home-mockup-light space-y-5 p-6 sm:p-8"
                aria-hidden="true"
              >
                <div className="flex items-center justify-between border-b border-hairline pb-3.5">
                  <span className="inline-flex items-center gap-2 font-mono text-[10.5px] font-semibold tracking-[0.16em] uppercase text-ink-subtle">
                    <MessageSquare className="h-3.5 w-3.5 text-vice-pink" />
                    <span>{t.home.ch1.mockGoalsLabel}</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-surface-soft px-2.5 py-1 font-mono text-[10px] font-semibold tracking-[0.12em] whitespace-nowrap vice-gradient-text">
                    <Clock className="h-3 w-3 text-vice-orange" />
                    <span>{t.home.ch1.mockTempo}</span>
                  </span>
                </div>

                {/* Mini mission goals */}
                <div className="grid gap-2 sm:grid-cols-3">
                  {t.home.ch1.mockGoals.map((goal) => (
                    <div
                      key={goal.text}
                      className={`flex items-start gap-2 rounded-xl px-3 py-2 text-xs leading-snug ${
                        goal.done ? 'bg-vice-violet/7 text-ink-subtle' : 'bg-surface-soft font-medium text-ink'
                      }`}
                    >
                      {goal.done ? (
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-vice-violet" />
                      ) : (
                        <Circle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-icon" />
                      )}
                      <span className={goal.done ? 'line-through' : ''}>{goal.text}</span>
                    </div>
                  ))}
                </div>

                {/* Mini blurred audio-first dialogue exchange */}
                <div className="space-y-3.5 border-t border-hairline pt-4">
                  <div className="max-w-[84%] space-y-1.5">
                    <span className="font-mono text-[9.5px] font-semibold tracking-[0.16em] uppercase text-vice-pink">
                      Lucia
                    </span>
                    <p className="text-[15px] text-ink blur-[4.5px] select-none">{t.home.ch1.mockBlurred}</p>
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-hairline bg-canvas px-2.5 py-1 font-mono text-[10px] text-ink-muted">
                      <Play className="h-2.5 w-2.5 fill-current text-ink" />
                      <span>{t.home.ch1.mockPlay} · 0.8x</span>
                    </span>
                  </div>

                  <div className="ml-auto max-w-[82%] space-y-1 rounded-2xl rounded-tr-sm bg-ink px-4 py-3 text-white">
                    <span className="block font-mono text-[9px] font-semibold tracking-[0.16em] uppercase text-zinc-400">
                      {t.home.ch1.mockUserLabel}
                    </span>
                    <p className="text-[13.5px] font-medium">{t.home.ch1.mockUser}</p>
                  </div>

                  <div className="max-w-[84%] space-y-1.5">
                    <span className="font-mono text-[9.5px] font-semibold tracking-[0.16em] uppercase text-vice-pink">
                      Lucia
                    </span>
                    <p className="text-[15px] font-medium text-ink">{t.home.ch1.mockReply}</p>
                    <span className="block h-0.5 w-20 rounded-full vice-gradient-bg opacity-75" />
                  </div>
                </div>

                {/* Mini voice console strip */}
                <div className="flex items-center justify-between border-t border-hairline pt-4">
                  <span className="inline-flex items-center gap-2 rounded-xl bg-ink px-4 py-2 text-xs font-medium text-white">
                    <Mic className="h-3.5 w-3.5 text-vice-pink" />
                    <span>{t.home.ch1.mockRecord}</span>
                  </span>
                  <div className="flex items-center gap-1">
                    {[8, 14, 20, 12, 18, 10, 15, 7].map((barH, i) => (
                      <span
                        key={i}
                        className="w-0.5 rounded-full bg-hairline-strong"
                        style={{ height: `${barH}px` }}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4. CHAPTER 02 — PRACTICE 10 SENTENCES (Atmospheric Obsidian band, Showcase LEFT / Text RIGHT) */}
      <section
        id="home-ch-02"
        ref={(el) => {
          chapterRefs.current['home-ch-02'] = el;
        }}
        data-surface="dark"
        className="home-dark-atmosphere scroll-mt-20 border-y border-white/8 px-4 py-20 text-white sm:px-6 sm:py-28"
      >
        <div className="mx-auto grid w-full max-w-6xl items-center gap-12 lg:grid-cols-12 lg:gap-14">
          {/* Enlarged dark animated Vice-rimmed drill evaluation preview */}
          <div className="order-2 lg:order-1 lg:col-span-7">
            <div
              ref={(el) => {
                parallaxRefs.current[1] = el;
              }}
              className="will-change-transform"
            >
              <div
                data-home-reveal
                className="home-curtain-reveal home-mockup-dark space-y-6 p-6 sm:p-8"
                aria-hidden="true"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 font-mono text-[10.5px] font-semibold tracking-[0.16em] uppercase text-zinc-400">
                    <Zap className="h-3.5 w-3.5 text-vice-orange" />
                    <span>{t.home.ch2.mockPromptLabel}</span>
                  </span>
                  <div className="flex items-center gap-3 font-mono text-[10.5px] font-semibold">
                    <span className="inline-flex items-center gap-1 text-zinc-300">
                      <span className="h-1.5 w-1.5 rounded-full bg-vice-pink" />3
                    </span>
                    <span className="inline-flex items-center gap-1 text-zinc-400">
                      <span className="h-1.5 w-1.5 rounded-full bg-zinc-500" />1
                    </span>
                    <span className="text-zinc-500">04 / 10</span>
                  </div>
                </div>

                <div className="font-display text-2xl font-bold tracking-tight text-white sm:text-4xl">
                  {t.home.ch2.mockPrompt}
                </div>

                <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                  <div className="h-full w-2/5 rounded-full vice-gradient-bg" />
                </div>

                <div className="flex items-center justify-between gap-4 border-t border-white/10 pt-5">
                  <div className="space-y-1.5">
                    <span className="inline-flex rounded-full border border-vice-violet/40 bg-vice-violet/15 px-2.5 py-0.5 font-mono text-[10px] font-semibold tracking-[0.16em] uppercase text-vice-pink">
                      {t.home.ch2.mockVerdict}
                    </span>
                    <p className="text-lg font-medium text-white sm:text-xl">{t.home.ch2.mockAnswer}</p>
                  </div>
                  <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/5 text-vice-pink">
                    <Volume2 className="h-4.5 w-4.5" />
                  </span>
                </div>

                <div className="rounded-xl border-l-2 border-vice-violet bg-white/4 px-4 py-3.5">
                  <span className="block font-mono text-[9.5px] font-semibold tracking-[0.16em] uppercase text-zinc-400">
                    {t.home.ch2.mockCardLabel}
                  </span>
                  <span className="mt-1 block text-sm font-semibold text-white sm:text-base">
                    {t.home.ch2.mockCardTitle}
                  </span>
                  <span className="mt-0.5 block font-mono text-xs text-zinc-400">{t.home.ch2.mockCardRule}</span>
                </div>
              </div>
            </div>
          </div>

          <ChapterCopy
            num="02"
            eyebrow={t.home.ch2.eyebrow}
            title={t.home.ch2.title}
            steps={t.practice.steps}
            dark
            className="order-1 lg:order-2 lg:col-span-5"
          >
            <ChapterActionLink label={t.home.ch2.cta} onClick={() => onNavigate('studio', 'drill')} dark />
          </ChapterCopy>
        </div>
      </section>

      {/* 5. CHAPTER 03 — CHEAT SHEET (Light transparent band, Text LEFT / Framed Showcase RIGHT) */}
      <section
        id="home-ch-03"
        ref={(el) => {
          chapterRefs.current['home-ch-03'] = el;
        }}
        className="scroll-mt-20 px-4 py-16 sm:px-6 sm:py-24"
      >
        <div className="mx-auto grid w-full max-w-6xl items-center gap-12 lg:grid-cols-12 lg:gap-14">
          <ChapterCopy
            num="03"
            eyebrow={t.home.ch3.eyebrow}
            title={t.home.ch3.title}
            steps={t.home.ch3.steps}
            className="lg:col-span-5"
          >
            <ChapterActionLink label={t.home.ch3.cta} onClick={() => onNavigate('guide')} />
          </ChapterCopy>

          <div className="lg:col-span-7">
            <div
              ref={(el) => {
                parallaxRefs.current[2] = el;
              }}
              className="will-change-transform"
            >
              <div
                data-home-reveal
                className="home-curtain-reveal home-mockup-light space-y-6 p-6 sm:p-8"
                aria-hidden="true"
              >
                <div className="flex items-center justify-between border-b border-hairline pb-3.5">
                  <span className="inline-flex items-center gap-2 font-mono text-[10.5px] font-semibold tracking-[0.16em] uppercase text-ink-subtle">
                    <Sparkles className="h-3.5 w-3.5 text-vice-pink" />
                    <span>{t.home.ch3.mockInputLabel}</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-hairline bg-canvas px-2.5 py-1 font-mono text-[10px] text-ink-muted">
                    <Play className="h-2.5 w-2.5 fill-current text-ink" />
                    <span>{t.home.ch3.mockAudio}</span>
                  </span>
                </div>

                <div className="space-y-2">
                  <p className="font-mono text-xs text-ink-faint line-through sm:text-sm">{t.home.ch3.mockWrong}</p>
                  <p className="font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">
                    {t.home.ch3.mockRight}
                  </p>
                  <p className="text-sm font-medium whitespace-nowrap italic vice-gradient-text">
                    {t.home.ch3.mockTranslation}
                  </p>
                </div>

                <div className="rounded-xl bg-surface-soft px-4 py-3 text-xs leading-relaxed text-ink-muted sm:text-[13px]">
                  <span className="mr-2 font-mono text-[9.5px] font-semibold tracking-[0.14em] uppercase text-vice-pink">
                    Lucia
                  </span>
                  {t.home.ch3.mockNote}
                </div>

                {/* Mini tense rail preview */}
                <div className="border-t border-hairline pt-4">
                  <div className="flex flex-wrap items-center justify-between gap-2.5">
                    {t.home.ch3.mockZones.map((zone, idx) => (
                      <Fragment key={zone.label}>
                        {idx > 0 && <span className="hidden h-px flex-1 bg-hairline-strong sm:block" />}
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-mono text-[10.5px] font-semibold ${
                            zone.active ? 'bg-ink text-white shadow-sm' : 'text-ink-faint'
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              zone.active ? 'vice-gradient-bg' : 'bg-hairline-strong'
                            }`}
                          />
                          <span>{zone.label}</span>
                        </span>
                      </Fragment>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 6. CHAPTER 04 — NOTES & SLIP-UPS (Subtle soft-tint band, Balanced Framed Showcase LEFT / Text RIGHT) */}
      <section
        id="home-ch-04"
        ref={(el) => {
          chapterRefs.current['home-ch-04'] = el;
        }}
        className="scroll-mt-20 border-t border-hairline bg-surface-soft/85 px-4 py-16 sm:px-6 sm:py-24"
      >
        <div className="mx-auto grid w-full max-w-6xl items-center gap-12 lg:grid-cols-12 lg:gap-14">
          <div className="order-2 lg:order-1 lg:col-span-7">
            <div
              ref={(el) => {
                parallaxRefs.current[3] = el;
              }}
              className="will-change-transform"
            >
              <div
                data-home-reveal
                className="home-curtain-reveal home-mockup-light space-y-5 p-6 sm:p-8"
                aria-hidden="true"
              >
                {/* Stacked sanitized PDF sources */}
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="flex items-center gap-3 rounded-xl bg-surface-soft px-3.5 py-3">
                    <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-ink text-white">
                      <FileText className="h-4.5 w-4.5" />
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <p className="truncate font-mono text-xs font-semibold text-ink">{t.home.ch4.mockFileA1}</p>
                        <span className="rounded bg-white px-1.5 py-0.5 font-mono text-[9px] font-semibold text-ink-muted">
                          A1
                        </span>
                      </div>
                      <p className="text-[11px] text-ink-subtle">{t.home.ch4.mockStatsA1}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 rounded-xl bg-surface-soft px-3.5 py-3">
                    <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-ink text-white">
                      <FileText className="h-4.5 w-4.5 text-vice-pink" />
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <p className="truncate font-mono text-xs font-semibold text-ink">{t.home.ch4.mockFile}</p>
                        <span className="rounded bg-white px-1.5 py-0.5 font-mono text-[9px] font-semibold text-ink-muted">
                          A2
                        </span>
                      </div>
                      <p className="text-[11px] text-ink-subtle">{t.home.ch4.mockStats}</p>
                    </div>
                  </div>
                </div>

                {/* Connecting editorial Vice divider */}
                <div className="flex items-center gap-3">
                  <span className="h-px flex-1 bg-hairline" />
                  <ArrowDown className="h-3.5 w-3.5 text-vice-pink" />
                  <span className="h-px flex-1 bg-hairline" />
                </div>

                {/* Two realistic slip-up mastery rows with streak progress bars */}
                <div className="space-y-3.5">
                  <div className="space-y-2 border-l-2 border-vice-violet pl-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-baseline gap-2.5 font-display text-lg font-bold sm:text-xl">
                        <span className="text-vice-pink line-through decoration-vice-pink/60">
                          {t.home.ch4.mockMistake}
                        </span>
                        <ArrowRight className="h-4 w-4 text-ink-icon" />
                        <span className="text-vice-violet-deep">{t.home.ch4.mockFix}</span>
                      </div>
                      <span className="font-mono text-[10px] font-semibold tracking-[0.14em] whitespace-nowrap uppercase vice-gradient-text">
                        {t.home.ch4.mockStreak}
                      </span>
                    </div>
                    <div className="h-1 w-full overflow-hidden rounded-full bg-surface-soft">
                      <div className="h-full w-full rounded-full vice-gradient-bg" />
                    </div>
                  </div>

                  <div className="space-y-2 border-l-2 border-vice-orange pl-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-baseline gap-2.5 font-display text-lg font-bold sm:text-xl">
                        <span className="text-vice-pink line-through decoration-vice-pink/60">
                          {t.home.ch4.mockMistake2}
                        </span>
                        <ArrowRight className="h-4 w-4 text-ink-icon" />
                        <span className="text-ink">{t.home.ch4.mockFix2}</span>
                      </div>
                      <span className="font-mono text-[10px] font-semibold tracking-[0.14em] uppercase text-ink-subtle">
                        {t.home.ch4.mockStreak2}
                      </span>
                    </div>
                    <div className="h-1 w-full overflow-hidden rounded-full bg-surface-soft">
                      <div className="h-full w-1/2 rounded-full bg-vice-orange" />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <ChapterCopy
            num="04"
            eyebrow={t.home.ch4.eyebrow}
            title={t.home.ch4.title}
            steps={t.home.ch4.steps}
            className="order-1 lg:order-2 lg:col-span-5"
          >
            <div className="flex flex-wrap items-center gap-6">
              {isOwner ? (
                <>
                  <ChapterActionLink label={t.home.ch4.ctaOwnerMaterials} onClick={() => onNavigate('topics')} />
                  <ChapterActionLink
                    label={t.home.ch4.ctaOwnerWeakSpots}
                    onClick={() => onNavigate('weakspots')}
                    muted
                  />
                </>
              ) : (
                <>
                  <ChapterActionLink
                    label={t.home.ch4.ctaDemo}
                    onClick={() => onNavigate('studio', 'roleplay')}
                  />
                  <button
                    type="button"
                    onClick={onOpenLogin}
                    className="inline-flex items-center gap-1.5 pb-1 text-xs font-medium text-ink-subtle transition-colors duration-200 hover:text-ink"
                  >
                    <Lock className="h-3.5 w-3.5 text-vice-pink" aria-hidden="true" />
                    <span>{t.home.ch4.ctaUnlock}</span>
                  </button>
                </>
              )}
            </div>
          </ChapterCopy>
        </div>
      </section>

      {/* 7. FINAL 50/50 SPLIT CLOSING BAND — Mirrored outer-to-center gradient top bars (origin-left / origin-right) */}
      <section ref={splitRef} className="grid w-full border-t border-hairline md:grid-cols-2">
        <button
          type="button"
          onClick={() => onNavigate('studio', 'roleplay')}
          className="group relative flex flex-col items-start justify-between gap-8 overflow-hidden bg-white px-6 py-12 text-left transition-colors duration-300 hover:bg-canvas focus:outline-none sm:px-12 sm:py-14 lg:pl-[max(3rem,calc((100vw-72rem)/2+1.5rem))]"
        >
          <span
            className="pointer-events-none absolute inset-x-0 top-0 h-0.75 origin-left scale-x-0 bg-linear-to-r from-vice-orange via-vice-pink to-vice-violet transition-transform duration-500 ease-out group-hover:scale-x-100"
            aria-hidden="true"
          />
          <span className="font-mono text-[10px] font-semibold tracking-[0.2em] uppercase text-ink-subtle">
            {t.home.splitLeft.label}
          </span>
          <div className="max-w-sm space-y-2.5">
            <h2 className="font-display text-4xl font-bold tracking-[-0.03em] text-ink sm:text-5xl">
              {t.home.splitLeft.title}
            </h2>
            <p className="text-sm leading-relaxed text-pretty text-ink-muted">{t.home.splitLeft.desc}</p>
          </div>
          <span className="inline-flex items-center gap-2 font-mono text-xs font-semibold tracking-[0.14em] uppercase text-ink transition-colors duration-200 group-hover:text-vice-pink">
            <span>{t.home.splitLeft.cta}</span>
            <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1.5" aria-hidden="true" />
          </span>
        </button>

        <button
          type="button"
          data-surface="dark"
          onClick={() => onNavigate('studio', 'drill')}
          className="home-dark-atmosphere group relative flex flex-col items-start justify-between gap-8 overflow-hidden px-6 py-12 text-left text-white focus:outline-none sm:px-12 sm:py-14 lg:pr-[max(3rem,calc((100vw-72rem)/2+1.5rem))]"
        >
          <span
            className="pointer-events-none absolute inset-x-0 top-0 h-0.75 origin-right scale-x-0 bg-linear-to-l from-vice-orange via-vice-pink to-vice-violet transition-transform duration-500 ease-out group-hover:scale-x-100"
            aria-hidden="true"
          />
          <span className="relative z-10 font-mono text-[10px] font-semibold tracking-[0.2em] uppercase text-zinc-400">
            {t.home.splitRight.label}
          </span>
          <div className="relative z-10 max-w-sm space-y-2.5">
            <h2 className="font-display text-4xl font-bold tracking-[-0.03em] text-white sm:text-5xl">
              {t.home.splitRight.title}
            </h2>
            <p className="text-sm leading-relaxed text-pretty text-zinc-400">{t.home.splitRight.desc}</p>
          </div>
          <span className="relative z-10 inline-flex items-center gap-2 font-mono text-xs font-semibold tracking-[0.14em] uppercase text-white transition-colors duration-200 group-hover:text-vice-orange">
            <span>{t.home.splitRight.cta}</span>
            <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1.5" aria-hidden="true" />
          </span>
        </button>
      </section>
    </div>
  );
}
