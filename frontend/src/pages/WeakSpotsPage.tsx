import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Loader2, RotateCcw } from 'lucide-react';
import { api, getFriendlyErrorMessage } from '../api/client';
import type { WeakSpotDto } from '../types/api';

interface WeakSpotsPageProps {
  isActive: boolean;
}

type FilterMode = 'active' | 'mastered' | 'all';

const CATEGORY_LABELS: Record<string, string> = {
  article: 'Rodzajnik',
  conjugation: 'Odmiana',
  preposition: 'Przyimek',
  accent: 'Akcent',
  vocabulary: 'Słownictwo',
  word_order: 'Szyk zdania',
};

// Owner-only tracker for recurring Spanish errors with active/mastered filtering and silent refresh on tab return.
export function WeakSpotsPage({ isActive }: WeakSpotsPageProps) {
  const [weakSpots, setWeakSpots] = useState<WeakSpotDto[]>([]);
  const [filter, setFilter] = useState<FilterMode>('active');
  const [loading, setLoading] = useState(true);
  const [togglingId, setTogglingId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const wasActiveRef = useRef(isActive);

  const loadWeakSpots = useCallback(async (silent = false) => {
    if (!silent) {
      setLoading(true);
    }
    setError(null);
    try {
      const data = await api.getWeakSpots();
      setWeakSpots(data);
    } catch (err) {
      setError(getFriendlyErrorMessage(err));
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    void loadWeakSpots(false);
  }, [loadWeakSpots]);

  useEffect(() => {
    if (isActive && !wasActiveRef.current) {
      void loadWeakSpots(true);
    }
    wasActiveRef.current = isActive;
  }, [isActive, loadWeakSpots]);

  const handleToggleMaster = async (item: WeakSpotDto) => {
    setTogglingId(item.id);
    setError(null);
    try {
      const updated = await api.toggleWeakSpotMaster(item.id, !item.mastered);
      setWeakSpots((prev) => prev.map((ws) => (ws.id === updated.id ? updated : ws)));
    } catch (err) {
      setError(getFriendlyErrorMessage(err));
    } finally {
      setTogglingId(null);
    }
  };

  const activeCount = weakSpots.filter((w) => !w.mastered).length;
  const masteredCount = weakSpots.filter((w) => w.mastered).length;

  const filtered = weakSpots.filter((item) => {
    if (filter === 'active') {
      return !item.mastered;
    }
    if (filter === 'mastered') {
      return item.mastered;
    }
    return true;
  });

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <section className="overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white p-6 shadow-sm vice-hairline-top">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="mb-1 font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-[#6B7280]">
              ADAPTACYJNA NAUKA / SŁABE PUNKTY
            </div>
            <h1 className="text-xl font-semibold tracking-tight text-[#09090B]">Rejestr powtarzających się błędów</h1>
            <p className="mt-1 text-sm text-[#52525B]">
              Aktywne słabe punkty są automatycznie wplatane w nowe scenariusze Roleplay oraz serie Voice Drill. Dwie
              poprawne odpowiedzi pod rząd oznaczają wpis jako opanowany.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] p-1">
            {(
              [
                ['active', `Aktywne (${activeCount})`],
                ['mastered', `Opanowane (${masteredCount})`],
                ['all', `Wszystkie (${weakSpots.length})`],
              ] as const
            ).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                onClick={() => setFilter(mode)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  filter === mode ? 'bg-[#09090B] text-white' : 'text-[#52525B] hover:text-[#09090B]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {error && (
          <div className="mt-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}
      </section>

      {loading ? (
        <div className="flex items-center justify-center gap-2 py-12 text-xs text-[#6B7280]">
          <Loader2 className="h-4 w-4 animate-spin text-[#EC4899]" />
          <span className="font-mono uppercase tracking-wider">Ładowanie słabych punktów...</span>
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-[#E5E7EB] bg-white p-8 text-center shadow-sm">
          <p className="text-sm font-medium text-[#09090B]">Brak wpisów w tej zakładce</p>
          <p className="mt-1 text-xs text-[#6B7280]">
            Błędy wykryte podczas rozmów Roleplay i treningu Voice Drill pojawią się tutaj automatycznie.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((item) => (
            <article
              key={item.id}
              className="flex flex-col justify-between gap-4 rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-sm sm:flex-row sm:items-center"
            >
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-md border border-[#E5E7EB] bg-[#FAFAFA] px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#52525B]">
                    {CATEGORY_LABELS[item.category] ?? item.category}
                  </span>
                  <span className="font-mono text-[11px] text-[#6B7280]">
                    Błędów: <strong className="text-[#09090B]">{item.errorCount}</strong>
                  </span>
                  <span className="font-mono text-[11px] text-[#6B7280]">
                    Seria: <strong className="text-[#09090B]">{item.correctStreak} / 2</strong>
                  </span>
                  {item.mastered && (
                    <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-emerald-700">
                      OPANOWANE
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-baseline gap-2 text-sm">
                  <span className="text-rose-700 line-through decoration-rose-300">{item.userMistake}</span>
                  <span className="font-mono text-xs text-[#9CA3AF]">-&gt;</span>
                  <span className="font-semibold text-emerald-800">{item.correctForm}</span>
                </div>

                <p className="text-xs leading-relaxed text-[#52525B]">{item.shortRulePl}</p>
              </div>

              <button
                type="button"
                onClick={() => void handleToggleMaster(item)}
                disabled={togglingId === item.id}
                className={`inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-medium transition-colors disabled:opacity-45 ${
                  item.mastered
                    ? 'border-[#E5E7EB] bg-white text-[#52525B] hover:bg-[#FAFAFA] hover:text-[#09090B]'
                    : 'border-[#18181B] bg-[#09090B] text-white hover:bg-[#18181B]'
                }`}
              >
                {togglingId === item.id ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : item.mastered ? (
                  <RotateCcw className="h-3.5 w-3.5" />
                ) : (
                  <CheckCircle2 className="h-3.5 w-3.5" />
                )}
                <span>{item.mastered ? 'Przywróć do nauki' : 'Oznacz jako opanowane'}</span>
              </button>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
