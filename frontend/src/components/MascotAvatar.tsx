import { useState } from 'react';
import { Check, Headphones, Loader2, Sparkles, Volume2 } from 'lucide-react';
import type { MascotState } from '../types/api';

interface MascotAvatarProps {
  state: MascotState;
  audioLevel?: number;
  size?: 'sm' | 'md' | 'lg';
  showStatusLabel?: boolean;
}

const STATE_LABELS: Record<MascotState, string> = {
  idle: 'GOTOWA',
  listening: 'SŁUCHAM',
  thinking: 'ANALIZUJĘ',
  speaking: 'MÓWIĘ',
  happy: 'ŚWIETNIE',
};

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', { box: string; icon: string }> = {
  sm: { box: 'h-14 w-14', icon: 'h-5 w-5' },
  md: { box: 'h-20 w-20', icon: 'h-6 w-6' },
  lg: { box: 'h-28 w-28', icon: 'h-8 w-8' },
};

// Module-level cache preventing repeated image requests for missing optional WebP assets.
const missingMascotAssets = new Set<string>();

// Renders the interactive Spanish assistant mascot with automatic Vice-gradient orbital fallback.
export function MascotAvatar({
  state,
  audioLevel = 0,
  size = 'md',
  showStatusLabel = true,
}: MascotAvatarProps) {
  const assetSrc = `/mascot/${state}.webp`;
  const [failedAssets, setFailedAssets] = useState<Record<string, boolean>>({});
  const isFallback = missingMascotAssets.has(assetSrc) || Boolean(failedAssets[assetSrc]);

  const clampedLevel = Math.max(0, Math.min(1, audioLevel));
  const auraScale =
    state === 'speaking' || state === 'listening'
      ? 1 + clampedLevel * 0.24
      : state === 'happy'
        ? 1.08
        : 1;
  const auraOpacity =
    state === 'speaking' || state === 'listening'
      ? 0.28 + clampedLevel * 0.55
      : state === 'happy'
        ? 0.48
        : state === 'thinking'
          ? 0.32
          : 0.16;

  const dimensions = SIZE_CLASSES[size];

  const handleImageError = () => {
    missingMascotAssets.add(assetSrc);
    setFailedAssets((prev) => ({ ...prev, [assetSrc]: true }));
  };

  return (
    <div className="flex flex-col items-center gap-2 select-none">
      <div className={`relative flex items-center justify-center ${dimensions.box}`}>
        {/* Dynamic Vice Sunset aura ring tied to live audio volume or assistant state */}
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
          <img
            src={assetSrc}
            alt={`Asystentka Habla — ${STATE_LABELS[state]}`}
            onError={handleImageError}
            className={`relative z-10 h-full w-full object-contain drop-shadow-sm transition-transform duration-200 ${
              state === 'idle' ? 'animate-mascot-float' : ''
            } ${state === 'happy' ? 'scale-105' : ''}`}
          />
        ) : (
          <div
            className={`relative z-10 flex h-full w-full items-center justify-center rounded-full bg-white shadow-sm ${
              state === 'idle' ? 'animate-mascot-float' : ''
            }`}
            aria-label={`Asystentka Habla — ${STATE_LABELS[state]}`}
          >
            {/* Outer rotating Vice Sunset orbital ring */}
            <div
              className={`absolute inset-0 rounded-full p-[2px] vice-gradient-bg ${
                state === 'thinking' || state === 'speaking' || state === 'listening'
                  ? 'animate-vice-orbit'
                  : ''
              }`}
            >
              <div className="h-full w-full rounded-full bg-white" />
            </div>

            {/* Inner dark core */}
            <div className="relative z-10 flex h-[76%] w-[76%] items-center justify-center rounded-full border border-[#E5E7EB] bg-[#FAFAFA] text-[#18181B]">
              {state === 'listening' && <Headphones className={`${dimensions.icon} text-[#EC4899]`} />}
              {state === 'thinking' && <Loader2 className={`${dimensions.icon} animate-spin text-[#8B5CF6]`} />}
              {state === 'speaking' && <Volume2 className={`${dimensions.icon} text-[#FF7A18]`} />}
              {state === 'happy' && <Check className={`${dimensions.icon} text-emerald-600`} />}
              {state === 'idle' && <Sparkles className={`${dimensions.icon} text-[#18181B]`} />}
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
