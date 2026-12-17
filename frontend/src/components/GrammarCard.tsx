import { BookOpen } from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import type { GrammarCardDto } from '../types/api';

interface GrammarCardProps {
  card: GrammarCardDto;
}

// Editorial contextual grammar micro-card with Vice left rail shown after spoken evaluation.
export function GrammarCard({ card }: GrammarCardProps) {
  const { t } = useI18n();

  return (
    <div className="studio-interactive-row relative overflow-hidden rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] py-3.5 pr-4 pl-5 text-center sm:text-left">
      <div className="absolute top-0 bottom-0 left-0 w-1 vice-gradient-bg" aria-hidden="true" />

      <div className="mb-1 flex items-center justify-center gap-2 sm:justify-start">
        <BookOpen className="h-3.5 w-3.5 text-[#EC4899]" />
        <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#6B7280]">
          {t.grammarCard.eyebrow}
        </span>
      </div>

      <h3 className="font-display text-sm font-semibold text-[#09090B]">{card.title}</h3>
      <p className="mt-1 text-xs leading-relaxed text-[#52525B] sm:text-sm">{card.shortExplanationPl}</p>

      {card.conjugationOrPattern && card.conjugationOrPattern.trim().length > 0 && (
        <div className="mt-2.5 break-words rounded-lg border border-[#E4E4E7] bg-white px-3 py-2 font-mono text-xs text-[#09090B]">
          {card.conjugationOrPattern}
        </div>
      )}
    </div>
  );
}
