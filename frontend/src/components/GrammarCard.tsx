import { BookOpen } from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import type { GrammarCardDto } from '../types/api';

interface GrammarCardProps {
  card: GrammarCardDto;
  dark?: boolean;
}

// Editorial contextual grammar micro-card with Vice left rail shown after spoken evaluation.
export function GrammarCard({ card, dark = false }: GrammarCardProps) {
  const { t } = useI18n();

  return (
    <div
      className={`studio-interactive-row relative overflow-hidden rounded-xl border py-3.5 pr-4 pl-5 text-center sm:text-left ${
        dark ? 'border-white/10 bg-white/4' : 'border-hairline bg-canvas'
      }`}
    >
      <div className="absolute top-0 bottom-0 left-0 w-1 vice-gradient-bg" aria-hidden="true" />

      <div className="mb-1 flex items-center justify-center gap-2 sm:justify-start">
        <BookOpen className="h-3.5 w-3.5 text-vice-pink" />
        <span
          className={`font-mono text-[10px] font-semibold uppercase tracking-[0.14em] ${
            dark ? 'text-zinc-400' : 'text-ink-subtle'
          }`}
        >
          {t.grammarCard.eyebrow}
        </span>
      </div>

      <h3 className={`font-display text-sm font-semibold ${dark ? 'text-white' : 'text-ink'}`}>{card.title}</h3>
      <p className={`mt-1 text-xs leading-relaxed sm:text-sm ${dark ? 'text-zinc-300' : 'text-ink-muted'}`}>
        {card.shortExplanationPl}
      </p>

      {card.conjugationOrPattern && card.conjugationOrPattern.trim().length > 0 && (
        <div
          className={`mt-2.5 wrap-break-word rounded-lg border px-3 py-2 font-mono text-xs ${
            dark ? 'border-white/10 bg-ink/70 text-zinc-100' : 'border-hairline bg-white text-ink'
          }`}
        >
          {card.conjugationOrPattern}
        </div>
      )}
    </div>
  );
}
