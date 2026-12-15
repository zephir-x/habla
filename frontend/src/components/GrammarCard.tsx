import { BookOpen } from 'lucide-react';
import type { GrammarCardDto } from '../types/api';

interface GrammarCardProps {
  card: GrammarCardDto;
}

// Concise contextual grammar micro-card shown after Voice Drill spoken evaluation.
export function GrammarCard({ card }: GrammarCardProps) {
  return (
    <div className="rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] p-4">
      <div className="mb-1.5 flex items-center gap-2">
        <BookOpen className="h-3.5 w-3.5 text-[#6B7280]" />
        <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#6B7280]">
          MIKRO-TEORIA
        </span>
      </div>

      <h3 className="text-sm font-semibold text-[#09090B]">{card.title}</h3>
      <p className="mt-1 text-sm leading-relaxed text-[#52525B]">{card.shortExplanationPl}</p>

      {card.conjugationOrPattern && card.conjugationOrPattern.trim().length > 0 && (
        <div className="mt-3 rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 font-mono text-xs text-[#18181B]">
          {card.conjugationOrPattern}
        </div>
      )}
    </div>
  );
}
