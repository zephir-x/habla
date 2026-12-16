import { Timer, Zap } from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import { AnimatedEllipsisText } from './AnimatedEllipsisText';

interface LuciaNudgeBubbleProps {
  message: string | null;
  centered?: boolean;
  reserveSpace?: boolean;
}

// Playful speech bubble with a fixed reserved slot so appearing/disappearing never shifts surrounding stage content.
export function LuciaNudgeBubble({ message, centered = false, reserveSpace = true }: LuciaNudgeBubbleProps) {
  if (!reserveSpace && !message) {
    return null;
  }

  return (
    <div
      className={`mt-2.5 flex min-h-[40px] items-center ${centered ? 'justify-center sm:justify-start' : 'justify-start'}`}
      role="status"
      aria-live="polite"
    >
      <div
        aria-hidden={!message}
        className={`inline-flex max-w-full items-center gap-2 rounded-2xl rounded-tl-sm border border-[#EC4899]/35 bg-gradient-to-r from-[#FF7A18]/[0.07] via-[#EC4899]/[0.07] to-[#8B5CF6]/[0.07] px-3.5 py-2 text-left text-xs font-medium text-[#18181B] shadow-[0_8px_20px_-14px_rgba(236,72,153,0.45)] transition-all duration-300 ${
          message ? 'translate-y-0 opacity-100' : 'pointer-events-none translate-y-1 opacity-0 select-none'
        }`}
      >
        <span className="h-2 w-2 shrink-0 rounded-full vice-gradient-flow" aria-hidden="true" />
        <span className="leading-snug">{message ? <AnimatedEllipsisText text={message} /> : '\u00A0'}</span>
      </div>
    </div>
  );
}

interface SessionPaceSummaryProps {
  nudgeCount: number;
  timerEnabled: boolean;
  centered?: boolean;
}

// Concise post-session speaking-pace verdict celebrating smooth flow or playfully noting 15s pauses.
export function SessionPaceSummary({ nudgeCount, timerEnabled, centered = false }: SessionPaceSummaryProps) {
  const { t } = useI18n();

  if (!timerEnabled && nudgeCount === 0) {
    return null;
  }

  const isFast = nudgeCount === 0;

  return (
    <div
      className={`flex items-start gap-2.5 rounded-xl border px-4 py-3 text-xs leading-relaxed ${
        centered ? 'w-full max-w-xl text-left' : ''
      } ${
        isFast
          ? 'border-[#8B5CF6]/30 bg-[#8B5CF6]/[0.06] text-[#09090B]'
          : 'border-[#FF7A18]/35 bg-[#FF7A18]/[0.06] text-[#7C2D12]'
      }`}
    >
      {isFast ? (
        <Zap className="mt-0.5 h-4 w-4 shrink-0 text-[#8B5CF6]" />
      ) : (
        <Timer className="mt-0.5 h-4 w-4 shrink-0 text-[#FF7A18]" />
      )}
      <span>{isFast ? t.nudge.summaryFast : t.nudge.summarySlow(nudgeCount)}</span>
    </div>
  );
}
