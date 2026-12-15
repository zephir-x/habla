import { useEffect, useState } from 'react';
import { Check, Headphones, Loader2, Sparkles, Volume2 } from 'lucide-react';
import type { MascotState } from '../types/api';

interface MascotAvatarProps {
  state: MascotState;
  audioLevel?: number;
  showStatusLabel?: boolean;
}

const ALL_STATES: readonly MascotState[] = ['idle', 'listening', 'thinking', 'speaking', 'happy'];

const STATE_LABELS: Record<MascotState, string> = {
  idle: 'GOTOWA',
  listening: 'SŁUCHAM',
  thinking: 'ANALIZUJĘ',
  speaking: 'MÓWIĘ',
  happy: 'ŚWIETNIE',
};

// Module-level caches preventing repeated 404 requests and preloading all 5 WebP assets once.
const missingMascotAssets = new Set<string>();
let preloadedOnce = false;

// Renders the crisp 96px/128px circular mascot with layered opacity crossfade and Vice aura ring.
export function MascotAvatar({
  state,
  audioLevel = 0,
  showStatusLabel = true,
}: MascotAvatarProps) {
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
      ? 1 + clampedLevel * 0.24
      : state === 'happy'
        ? 1.08
        : 1;
  const auraOpacity =
    state === 'speaking' || state === 'listening'
      ? 0.3 + clampedLevel * 0.55
      : state === 'happy'
        ? 0.48
        : state === 'thinking'
          ? 0.34
          : 0.16;

  const handleImageError = (src: string) => {
    missingMascotAssets.add(src);
    setFailedStates((prev) => (prev[src] ? prev : { ...prev, [src]: true }));
  };

  return (
    <div className="flex flex-col items-center gap-2 select-none">
      {/* Outer wrapper owns integer-pixel vertical float and aura pulsing; <img> stays untransformed */}
      <div
        className={`relative flex h-24 w-24 items-center justify-center sm:h-32 sm:w-32 ${
          state === 'idle' ? 'animate-mascot-float' : ''
        }`}
      >
        <div
          className={`pointer-events-none absolute inset-0 rounded-full vice-gradient-bg blur-md transition-transform duration-100 ${
            state === 'thinking' ? 'animate-vice-pulse' : ''
          }`}
          style={{
            transform: `scale(${auraScale.toFixed(3)})`,
            opacity: auraOpacity,
          }}
        />

        {!isFallback ? (
          <div className="relative z-10 h-full w-full overflow-hidden rounded-full border border-[#E5E7EB] bg-white shadow-sm">
            {ALL_STATES.map((layerState) => {
              const src = `/mascot/${layerState}.webp`;
              const isActive = layerState === state;
              return (
                <img
                  key={layerState}
                  src={src}
                  width={128}
                  height={128}
                  alt={isActive ? `Asystentka Habla — ${STATE_LABELS[layerState]}` : ''}
                  aria-hidden={!isActive}
                  draggable={false}
                  onError={() => handleImageError(src)}
                  className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-150 ${
                    isActive ? 'opacity-100' : 'pointer-events-none opacity-0'
                  }`}
                />
              );
            })}
          </div>
        ) : (
          <div
            className="relative z-10 flex h-full w-full items-center justify-center rounded-full bg-white shadow-sm"
            aria-label={`Asystentka Habla — ${STATE_LABELS[state]}`}
          >
            <div
              className={`absolute inset-0 rounded-full p-[2px] vice-gradient-bg ${
                state === 'thinking' || state === 'speaking' || state === 'listening'
                  ? 'animate-vice-orbit'
                  : ''
              }`}
            >
              <div className="h-full w-full rounded-full bg-white" />
            </div>

            <div className="relative z-10 flex h-[76%] w-[76%] items-center justify-center rounded-full border border-[#E5E7EB] bg-[#FAFAFA] text-[#18181B]">
              {state === 'listening' && <Headphones className="h-7 w-7 text-[#EC4899]" />}
              {state === 'thinking' && <Loader2 className="h-7 w-7 animate-spin text-[#8B5CF6]" />}
              {state === 'speaking' && <Volume2 className="h-7 w-7 text-[#FF7A18]" />}
              {state === 'happy' && <Check className="h-7 w-7 text-emerald-600" />}
              {state === 'idle' && <Sparkles className="h-7 w-7 text-[#18181B]" />}
            </div>
          </div>
        )}
      </div>

      {showStatusLabel && (
        <span
          className={`font-mono text-[10px] font-medium tracking-[0.14em] uppercase ${
            state === 'happy'
              ? 'vice-gradient-text font-semibold'
              : state === 'listening' || state === 'speaking'
                ? 'text-[#09090B]'
                : 'text-[#6B7280]'
          }`}
        >
          {STATE_LABELS[state]}
        </span>
      )}
    </div>
  );
}
