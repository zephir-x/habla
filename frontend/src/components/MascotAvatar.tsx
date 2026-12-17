import { useEffect, useState } from 'react';
import { Check, Clock, Headphones, Loader2, Sparkles, Volume2 } from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import type { MascotState } from '../types/api';
import { AnimatedEllipsisText } from './AnimatedEllipsisText';

interface MascotAvatarProps {
  state: MascotState;
  audioLevel?: number;
  showStatusLabel?: boolean;
  compact?: boolean;
}

const ALL_STATES: readonly MascotState[] = ['idle', 'listening', 'thinking', 'speaking', 'happy', 'waiting'];

// Module-level caches preventing repeated 404 requests and preloading all 6 WebP assets once.
const missingMascotAssets = new Set<string>();
let preloadedOnce = false;

// Renders the transparent Lucia WebP (exact 96/128px divisors, untransformed <img>) floating directly over a Vice glow.
export function MascotAvatar({
  state,
  audioLevel = 0,
  showStatusLabel = true,
  compact = false,
}: MascotAvatarProps) {
  const { t } = useI18n();
  const [failedStates, setFailedStates] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (preloadedOnce) {
      return;
    }
    preloadedOnce = true;
    for (const mascotState of ALL_STATES) {
      const img = new Image();
      img.src = `/mascot/${mascotState}.webp`;
    }
  }, []);

  const currentSrc = `/mascot/${state}.webp`;
  const isFallback = missingMascotAssets.has(currentSrc) || Boolean(failedStates[currentSrc]);

  const clampedLevel = Math.max(0, Math.min(1, audioLevel));
  const auraScale =
    state === 'speaking' || state === 'listening'
      ? 1.04 + clampedLevel * 0.24
      : state === 'happy'
        ? 1.12
        : state === 'waiting'
          ? 1.08
          : 1.02;
  const auraOpacity =
    state === 'speaking' || state === 'listening'
      ? 0.42 + clampedLevel * 0.48
      : state === 'happy'
        ? 0.56
        : state === 'waiting'
          ? 0.5
          : state === 'thinking'
            ? 0.44
            : 0.34;

  const sizeClass = compact ? 'h-24 w-24' : 'h-24 w-24 sm:h-32 sm:w-32';
  const isActivePulse = state === 'listening' || state === 'speaking' || state === 'thinking' || state === 'waiting';

  const handleImageError = (src: string) => {
    missingMascotAssets.add(src);
    setFailedStates((prev) => (prev[src] ? prev : { ...prev, [src]: true }));
  };

  return (
    <div className="flex flex-col items-center gap-2 select-none">
      {/* Outer wrapper owns integer-pixel vertical float and Vice glow behind transparent WebP; <img> stays untransformed */}
      <div
        className={`relative flex items-center justify-center ${sizeClass} ${
          state === 'idle' || state === 'thinking' || state === 'waiting' ? 'animate-mascot-float' : ''
        }`}
      >
        {/* Layered Vice sunset glow radiating directly behind Lucia with no white circular mask */}
        <div
          className={`pointer-events-none absolute inset-1 rounded-full vice-gradient-bg blur-xl transition-transform duration-100 ${
            state === 'thinking' || state === 'waiting' ? 'animate-vice-pulse' : ''
          }`}
          style={{
            transform: `scale(${auraScale.toFixed(3)})`,
            opacity: auraOpacity,
          }}
        />
        <div
          className="pointer-events-none absolute inset-2.5 rounded-full bg-linear-to-tr from-vice-orange/35 via-vice-pink/40 to-vice-violet/35 blur-md"
          style={{ opacity: Math.min(0.85, auraOpacity + 0.12) }}
        />

        {!isFallback ? (
          <div className="relative z-10 h-full w-full overflow-hidden rounded-full">
            {ALL_STATES.map((layerState) => {
              const src = `/mascot/${layerState}.webp`;
              const isActive = layerState === state;
              return (
                <img
                  key={layerState}
                  src={src}
                  width={128}
                  height={128}
                  decoding="async"
                  fetchPriority={layerState === 'idle' ? 'high' : 'low'}
                  alt={isActive ? t.a11y.mascotAlt(t.mascot[layerState]) : ''}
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
            aria-label={t.a11y.mascotAlt(t.mascot[state])}
          >
            <div
              className={`absolute inset-0 rounded-full p-0.5 vice-gradient-bg ${
                isActivePulse ? 'animate-vice-orbit' : ''
              }`}
            >
              <div className="h-full w-full rounded-full bg-white" />
            </div>

            <div className="relative z-10 flex h-[76%] w-[76%] items-center justify-center rounded-full border border-hairline bg-canvas text-ink-strong">
              {state === 'listening' && <Headphones className="h-7 w-7 text-vice-pink" />}
              {state === 'thinking' && <Loader2 className="h-7 w-7 animate-spin text-vice-violet" />}
              {state === 'speaking' && <Volume2 className="h-7 w-7 text-vice-orange" />}
              {state === 'happy' && <Check className="h-7 w-7 text-vice-violet" />}
              {state === 'waiting' && <Clock className="h-7 w-7 text-vice-orange" />}
              {state === 'idle' && <Sparkles className="h-7 w-7 text-ink-strong" />}
            </div>
          </div>
        )}
      </div>

      {showStatusLabel && (
        <span
          className={`font-mono text-[11px] font-semibold tracking-[0.2em] uppercase ${
            state === 'idle' ? 'text-ink-muted' : 'vice-gradient-text-flow'
          }`}
        >
          <AnimatedEllipsisText text={t.mascot[state]} />
        </span>
      )}
    </div>
  );
}
