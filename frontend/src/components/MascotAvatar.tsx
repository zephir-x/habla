import { useCallback, useEffect, useId, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { Check, Clock, Headphones, Loader2, Sparkles, Volume2 } from 'lucide-react';
import { soundEngine } from '../api/soundEngine';
import { useI18n } from '../i18n/I18nContext';
import type { MascotState } from '../types/api';
import { AnimatedEllipsisText } from './AnimatedEllipsisText';

interface MascotAvatarProps {
  state: MascotState;
  audioLevel?: number;
  showStatusLabel?: boolean;
  compact?: boolean;
  size?: 'compact' | 'default' | 'hero';
  interactive?: boolean;
  excited?: boolean;
  showGreeting?: boolean;
  dark?: boolean;
}

type BonusExpression = 'wink' | 'wave' | 'surprised';
type VisualExpression = MascotState | BonusExpression;

const ALL_STATES: readonly MascotState[] = ['idle', 'listening', 'thinking', 'speaking', 'happy', 'waiting'];
const BONUS_EXPRESSIONS: readonly BonusExpression[] = ['wink', 'wave', 'surprised'];

// Dense 21-bar equalizer arc spanning the exact same left/right endpoint heights (3.5/19 .. 13.5/19) beneath Lucia.
const ARC_START_NORM = 3.5 / 19; // Viewer's right endpoint
const ARC_END_NORM = 13.5 / 19; // Viewer's left endpoint
const VISUALIZER_BAR_COUNT = 21;
const VISUALIZER_BARS = Array.from({ length: VISUALIZER_BAR_COUNT }, (_, idx) => {
  const progress = idx / (VISUALIZER_BAR_COUNT - 1);
  const norm = ARC_START_NORM + progress * (ARC_END_NORM - ARC_START_NORM);
  const angle = Math.PI * (0.05 + norm * 0.9);
  const bell = Math.sin(((idx + 0.5) / VISUALIZER_BAR_COUNT) * Math.PI);
  return { idx, bell, cos: Math.cos(angle), sin: Math.sin(angle) };
});

// Module-level caches preventing repeated 404 requests, preloading all 6 core WebPs, and detecting optional bonus expressions once.
const missingMascotAssets = new Set<string>();
const availableBonusAssets = new Set<BonusExpression>();
const bonusListeners = new Set<() => void>();
let preloadedOnce = false;
let greetedThisSession = false;

function preloadMascotAssets(): void {
  if (preloadedOnce) {
    return;
  }
  preloadedOnce = true;

  for (const mascotState of ALL_STATES) {
    const img = new Image();
    img.src = `/mascot/${mascotState}.webp`;
  }

  // Optional user-supplied expressions activate automatically the moment the matching .webp is placed in public/mascot/.
  for (const bonus of BONUS_EXPRESSIONS) {
    const probe = new Image();
    probe.onload = () => {
      if (probe.naturalWidth > 0 && !availableBonusAssets.has(bonus)) {
        availableBonusAssets.add(bonus);
        bonusListeners.forEach((listener) => listener());
      }
    };
    probe.src = `/mascot/${bonus}.webp`;
  }
}

function getTimeOfDayBucket(): 'morning' | 'afternoon' | 'evening' {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 12) {
    return 'morning';
  }
  if (hour >= 12 && hour < 19) {
    return 'afternoon';
  }
  return 'evening';
}

function pickNextItem<T>(pool: readonly T[], lastItem: T | null): T {
  if (pool.length <= 1) {
    return pool[0];
  }
  const filtered = pool.filter((item) => item !== lastItem);
  const source = filtered.length > 0 ? filtered : pool;
  return source[Math.floor(Math.random() * source.length)];
}

// Renders the transparent Lucia WebP (exact 96/128px divisors, untransformed <img>) with a bottom-arc audio visualizer, magnetic Vice glow, and optional tap reactions.
export function MascotAvatar({
  state,
  audioLevel = 0,
  showStatusLabel = true,
  compact = false,
  size = 'default',
  interactive = false,
  excited = false,
  showGreeting = false,
  dark = false,
}: MascotAvatarProps) {
  const { t } = useI18n();
  const gradientId = useId();
  const [failedStates, setFailedStates] = useState<Record<string, boolean>>({});
  const [bonusList, setBonusList] = useState<BonusExpression[]>(() => [...availableBonusAssets]);
  const [overrideExpression, setOverrideExpression] = useState<VisualExpression | null>(null);
  const [quipText, setQuipText] = useState<string | null>(null);
  const [rippleKey, setRippleKey] = useState(0);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const auraGroupRef = useRef<HTMLDivElement | null>(null);
  const overrideTimerRef = useRef<number | null>(null);
  const quipTimerRef = useRef<number | null>(null);
  const rapidTapTimesRef = useRef<number[]>([]);
  const lastQuoteRef = useRef<string | null>(null);
  const lastExpressionRef = useRef<VisualExpression | null>(null);

  useEffect(() => {
    const syncBonus = () => setBonusList([...availableBonusAssets]);
    bonusListeners.add(syncBonus);
    preloadMascotAssets();
    return () => {
      bonusListeners.delete(syncBonus);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (overrideTimerRef.current !== null) {
        window.clearTimeout(overrideTimerRef.current);
      }
      if (quipTimerRef.current !== null) {
        window.clearTimeout(quipTimerRef.current);
      }
    };
  }, []);

  // Show a gentle time-of-day welcome bubble once per browser session on the currently visible launchpad/home view.
  useEffect(() => {
    if (!showGreeting || !interactive || greetedThisSession || state !== 'idle') {
      return;
    }
    const greeting = t.mascotInteract.greetings[getTimeOfDayBucket()];
    const showTimer = window.setTimeout(() => {
      if (greetedThisSession || stageRef.current?.offsetParent === null) {
        return;
      }
      greetedThisSession = true;
      setQuipText(greeting);
      if (availableBonusAssets.has('wave')) {
        setOverrideExpression('wave');
        overrideTimerRef.current = window.setTimeout(() => {
          setOverrideExpression((current) => (current === 'wave' ? null : current));
        }, 2000);
      }
      quipTimerRef.current = window.setTimeout(() => {
        setQuipText((current) => (current === greeting ? null : current));
      }, 3600);
    }, 650);

    return () => {
      window.clearTimeout(showTimer);
    };
  }, [interactive, showGreeting, state, t.mascotInteract.greetings]);

  const isBusyState = state === 'listening' || state === 'thinking' || state === 'speaking';
  const effectiveStatusState: MascotState = isBusyState
    ? state
    : overrideExpression === 'waiting'
      ? 'waiting'
      : overrideExpression !== null || (state === 'idle' && excited)
        ? 'happy'
        : state;
  const effectiveVisual: VisualExpression = isBusyState
    ? state
    : overrideExpression ?? (state === 'idle' && excited ? 'happy' : state);

  const currentSrc = `/mascot/${effectiveVisual}.webp`;
  const isFallback = missingMascotAssets.has(currentSrc) || Boolean(failedStates[currentSrc]);

  const clampedLevel = Math.max(0, Math.min(1, audioLevel));
  const isSpeakingNow = effectiveStatusState === 'speaking';
  const hasVoiceSignal = isSpeakingNow && clampedLevel > 0.012;
  const isAudioActive = isSpeakingNow || effectiveStatusState === 'listening';
  const auraScale = isAudioActive
    ? 1.05 + clampedLevel * 0.28
    : effectiveStatusState === 'happy'
      ? 1.14
      : effectiveStatusState === 'waiting'
        ? 1.08
        : 1.02;
  const auraOpacity = isAudioActive
    ? 0.44 + clampedLevel * 0.5
    : effectiveStatusState === 'happy'
      ? 0.58
      : effectiveStatusState === 'waiting'
        ? 0.5
        : effectiveStatusState === 'thinking'
          ? 0.44
          : 0.34;

  const resolvedSize = compact ? 'compact' : size;
  // Exact 512px divisors on desktop (128px default = 512/4, 256px hero = 512/2) keep crisp 2D outlines razor-sharp.
  const sizeClass =
    resolvedSize === 'compact'
      ? 'h-24 w-24'
      : resolvedSize === 'hero'
        ? 'h-40 w-40 sm:h-48 sm:w-48 lg:h-64 lg:w-64'
        : 'h-24 w-24 sm:h-32 sm:w-32';
  const intrinsicPx = resolvedSize === 'hero' ? 256 : 128;
  const isActivePulse =
    effectiveStatusState === 'listening' ||
    effectiveStatusState === 'speaking' ||
    effectiveStatusState === 'thinking' ||
    effectiveStatusState === 'waiting';

  const handleImageError = (src: string) => {
    missingMascotAssets.add(src);
    setFailedStates((prev) => (prev[src] ? prev : { ...prev, [src]: true }));
  };

  const handlePoke = useCallback(() => {
    if (!interactive || isBusyState) {
      return;
    }

    const now = performance.now();
    const recent = rapidTapTimesRef.current.filter((stamp) => now - stamp < 2400);
    recent.push(now);
    rapidTapTimesRef.current = recent;

    const isTickled = recent.length >= 3;
    const quotePool = isTickled ? t.mascotInteract.tickleQuotes : t.mascotInteract.tapQuotes;
    const nextQuote = pickNextItem(quotePool, lastQuoteRef.current);
    lastQuoteRef.current = nextQuote;

    let nextExpression: VisualExpression;
    if (isTickled) {
      rapidTapTimesRef.current = [];
      nextExpression = availableBonusAssets.has('surprised') ? 'surprised' : 'waiting';
    } else {
      const expressionPool: VisualExpression[] = ['happy', ...availableBonusAssets];
      nextExpression = pickNextItem(expressionPool, lastExpressionRef.current);
    }
    lastExpressionRef.current = nextExpression;

    setRippleKey((prev) => prev + 1);
    setOverrideExpression(nextExpression);
    setQuipText(nextQuote);
    void soundEngine.playSfx(isTickled ? 'nudge' : 'pop');

    if (overrideTimerRef.current !== null) {
      window.clearTimeout(overrideTimerRef.current);
    }
    if (quipTimerRef.current !== null) {
      window.clearTimeout(quipTimerRef.current);
    }

    overrideTimerRef.current = window.setTimeout(() => {
      setOverrideExpression(null);
    }, isTickled ? 2100 : 1650);

    quipTimerRef.current = window.setTimeout(() => {
      setQuipText(null);
    }, isTickled ? 2800 : 2300);
  }, [interactive, isBusyState, t.mascotInteract.tapQuotes, t.mascotInteract.tickleQuotes]);

  // Shifts only the soft background glow toward the cursor on desktop (<img> stays strictly untransformed for crisp lines).
  const handlePointerMove = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (!interactive || event.pointerType !== 'mouse') {
        return;
      }
      const stage = stageRef.current;
      const aura = auraGroupRef.current;
      if (!stage || !aura) {
        return;
      }
      const rect = stage.getBoundingClientRect();
      const nx = ((event.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 2;
      const ny = ((event.clientY - rect.top) / Math.max(1, rect.height) - 0.5) * 2;
      aura.style.setProperty('--aura-x', `${(nx * 8).toFixed(1)}px`);
      aura.style.setProperty('--aura-y', `${(ny * 8).toFixed(1)}px`);
    },
    [interactive],
  );

  const handlePointerLeave = useCallback(() => {
    const aura = auraGroupRef.current;
    if (aura) {
      aura.style.setProperty('--aura-x', '0px');
      aura.style.setProperty('--aura-y', '0px');
    }
  }, []);

  const showLiveQuip = interactive && !isBusyState && quipText !== null;
  const renderedExpressions: readonly VisualExpression[] =
    bonusList.length > 0 ? [...ALL_STATES, ...bonusList] : ALL_STATES;

  const avatarVisual = (
    <div
      className={`relative flex items-center justify-center ${sizeClass} ${
        effectiveStatusState === 'idle' || effectiveStatusState === 'thinking' || effectiveStatusState === 'waiting'
          ? 'animate-mascot-float'
          : ''
      }`}
    >
      {/* Magnetic Vice glow container (translating glow only; transparent WebP stays locked on integer pixels) */}
      <div ref={auraGroupRef} className="mascot-aura-magnet pointer-events-none absolute inset-0" aria-hidden="true">
        <div
          className={`absolute inset-1 rounded-full vice-gradient-bg blur-xl transition-transform duration-150 ${
            effectiveStatusState === 'thinking' || effectiveStatusState === 'waiting' ? 'animate-vice-pulse' : ''
          }`}
          style={{
            transform: `scale(${auraScale.toFixed(3)})`,
            opacity: auraOpacity,
          }}
        />
        <div
          className="absolute inset-2.5 rounded-full bg-linear-to-tr from-vice-orange/35 via-vice-pink/40 to-vice-violet/35 blur-md"
          style={{ opacity: Math.min(0.85, auraOpacity + 0.12) }}
        />
      </div>

      {/* Lower-arc audio visualizer: strictly hidden unless Lucia is actively speaking */}
      <svg
        viewBox="0 0 180 180"
        className={`pointer-events-none absolute transition-opacity duration-200 ${
          resolvedSize === 'hero'
            ? '-inset-8 h-[calc(100%+4rem)] w-[calc(100%+4rem)]'
            : '-inset-5 h-[calc(100%+2.5rem)] w-[calc(100%+2.5rem)]'
        }`}
        style={{
          opacity: isSpeakingNow ? (hasVoiceSignal ? 0.78 + clampedLevel * 0.22 : 0.28) : 0,
        }}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gradientId} x1="0%" y1="50%" x2="100%" y2="50%">
            <stop offset="0%" stopColor="var(--color-vice-orange)" />
            <stop offset="50%" stopColor="var(--color-vice-pink)" />
            <stop offset="100%" stopColor="var(--color-vice-violet)" />
          </linearGradient>
        </defs>
        {VISUALIZER_BARS.map(({ idx, bell, cos, sin }) => {
          const innerR = 64;
          const baseLen = 2.6 + bell * 3.4;
          const harmonic = 0.35 + 0.65 * Math.abs(Math.sin(idx * 1.37 + clampedLevel * 13));
          const extraLen = hasVoiceSignal ? (4.5 + clampedLevel * 17) * (0.3 + 0.7 * bell) * harmonic : 0;
          const outerR = Math.min(88, innerR + baseLen + extraLen);
          const strokeWidth = compact ? 1.85 + bell * 0.65 : 2.0 + bell * 0.7;

          return (
            <line
              key={idx}
              x1={(90 + cos * innerR).toFixed(2)}
              y1={(90 + sin * innerR).toFixed(2)}
              x2={(90 + cos * outerR).toFixed(2)}
              y2={(90 + sin * outerR).toFixed(2)}
              stroke={`url(#${gradientId})`}
              strokeWidth={strokeWidth.toFixed(2)}
              strokeLinecap="round"
              className="transition-all duration-75"
            />
          );
        })}
      </svg>

      {/* Expanding droplet ripple triggered on user tap */}
      {rippleKey > 0 && (
        <span key={rippleKey} className="mascot-tap-ripple pointer-events-none absolute inset-0 rounded-full" aria-hidden="true" />
      )}

      {!isFallback ? (
        <div className="relative z-10 h-full w-full overflow-hidden rounded-full">
          {renderedExpressions.map((layerExpr) => {
            const src = `/mascot/${layerExpr}.webp`;
            const isActive = layerExpr === effectiveVisual;
            return (
              <img
                key={layerExpr}
                src={src}
                width={intrinsicPx}
                height={intrinsicPx}
                decoding="async"
                fetchPriority={layerExpr === 'idle' ? 'high' : 'low'}
                alt={isActive ? t.a11y.mascotAlt(t.mascot[effectiveStatusState]) : ''}
                aria-hidden={!isActive}
                draggable={false}
                onError={() => handleImageError(src)}
                className={`absolute inset-0 h-full w-full object-contain transition-opacity duration-150 ${
                  isActive ? 'opacity-100' : 'pointer-events-none opacity-0'
                }`}
              />
            );
          })}
        </div>
      ) : (
        <div
          className="relative z-10 flex h-full w-full items-center justify-center rounded-full bg-white shadow-sm"
          aria-label={t.a11y.mascotAlt(t.mascot[effectiveStatusState])}
        >
          <div
            className={`absolute inset-0 rounded-full p-0.5 vice-gradient-bg ${
              isActivePulse ? 'animate-vice-orbit' : ''
            }`}
          >
            <div className="h-full w-full rounded-full bg-white" />
          </div>

          <div className="relative z-10 flex h-[76%] w-[76%] items-center justify-center rounded-full border border-hairline bg-canvas text-ink-strong">
            {effectiveStatusState === 'listening' && <Headphones className="h-7 w-7 text-vice-pink" />}
            {effectiveStatusState === 'thinking' && <Loader2 className="h-7 w-7 animate-spin text-vice-violet" />}
            {effectiveStatusState === 'speaking' && <Volume2 className="h-7 w-7 text-vice-orange" />}
            {effectiveStatusState === 'happy' && <Check className="h-7 w-7 text-vice-violet" />}
            {effectiveStatusState === 'waiting' && <Clock className="h-7 w-7 text-vice-orange" />}
            {effectiveStatusState === 'idle' && <Sparkles className="h-7 w-7 text-ink-strong" />}
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div
      ref={stageRef}
      onPointerMove={interactive ? handlePointerMove : undefined}
      onPointerLeave={interactive ? handlePointerLeave : undefined}
      className="relative flex flex-col items-center gap-3.5 select-none"
    >
      {/* Floating zero-shift quip bubble for greeting and tap interactions */}
      {showLiveQuip && (
        <div
          key={quipText}
          role="status"
          aria-live="polite"
          className={`mascot-quip-enter pointer-events-none absolute -top-3.5 left-1/2 z-30 w-max max-w-[min(20.5rem,calc(100vw-4rem))] -translate-x-1/2 -translate-y-full rounded-2xl border px-4 py-1.5 text-center text-[11px] leading-snug font-medium text-white shadow-lg sm:max-w-sm sm:rounded-full ${
            dark ? 'border-white/20 bg-ink-strong' : 'border-hairline bg-ink'
          }`}
        >
          {quipText}
          <span
            className={`absolute -bottom-1 left-1/2 h-2 w-2 -translate-x-1/2 rotate-45 border-r border-b ${
              dark ? 'border-white/20 bg-ink-strong' : 'border-hairline bg-ink'
            }`}
            aria-hidden="true"
          />
        </div>
      )}

      {interactive ? (
        <button
          type="button"
          onClick={handlePoke}
          aria-label={t.mascotInteract.pokeAria}
          className={`group relative rounded-full bg-transparent p-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-vice-pink/60 focus-visible:ring-offset-4 ${
            dark ? 'focus-visible:ring-offset-ink' : 'focus-visible:ring-offset-canvas'
          }`}
        >
          {avatarVisual}
        </button>
      ) : (
        avatarVisual
      )}

      {showStatusLabel && (
        <span
          className={`font-mono text-[11px] font-semibold tracking-[0.2em] uppercase ${
            effectiveStatusState === 'idle'
              ? dark
                ? 'text-zinc-400'
                : 'text-ink-muted'
              : 'vice-gradient-text-flow'
          }`}
        >
          <AnimatedEllipsisText text={t.mascot[effectiveStatusState]} />
        </span>
      )}
    </div>
  );
}
