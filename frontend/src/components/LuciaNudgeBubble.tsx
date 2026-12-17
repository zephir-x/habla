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
      className={`mt-2.5 flex min-h-10 items-center ${centered ? 'justify-center sm:justify-start' : 'justify-start'}`}
      role="status"
      aria-live="polite"
    >
      <div
        aria-hidden={!message}
        className={`inline-flex max-w-full items-center gap-2 rounded-2xl rounded-tl-sm border border-vice-pink/35 bg-linear-to-r from-vice-orange/[0.07] via-vice-pink/[0.07] to-vice-violet/[0.07] px-3.5 py-2 text-left text-xs font-medium text-ink-strong shadow-[0_8px_20px_-14px_rgba(236,72,153,0.45)] transition-all duration-300 ${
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
          ? 'border-vice-violet/30 bg-vice-violet/6 text-ink'
          : 'border-vice-orange/35 bg-vice-orange/6 text-vice-orange-dark'
      }`}
    >
      {isFast ? (
        <Zap className="mt-0.5 h-4 w-4 shrink-0 text-vice-violet" />
      ) : (
        <Timer className="mt-0.5 h-4 w-4 shrink-0 text-vice-orange" />
      )}
      <span>{isFast ? t.nudge.summaryFast : t.nudge.summarySlow(nudgeCount)}</span>
    </div>
  );
}
