import { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, Loader2, RotateCcw } from 'lucide-react';
import { api, getFriendlyErrorMessage } from '../api/client';
import type { NotificationVariant } from '../components/NotificationDock';
import type { WeakSpotDto } from '../types/api';

interface WeakSpotsPageProps {
  isActive: boolean;
  onNotify: (message: string, variant?: NotificationVariant) => void;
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

// Full-width viewport-locked WeakSpots studio with pinned filter header and independently scrollable error log.
export function WeakSpotsPage({ isActive, onNotify }: WeakSpotsPageProps) {
  const [weakSpots, setWeakSpots] = useState<WeakSpotDto[]>([]);
  const [filter, setFilter] = useState<FilterMode>('active');
  const [loading, setLoading] = useState(true);
  const [togglingId, setTogglingId] = useState<number | null>(null);
  const wasActiveRef = useRef(isActive);

  const loadWeakSpots = useCallback(
    async (silent = false) => {
      if (!silent) {
        setLoading(true);
      }
      try {
        const data = await api.getWeakSpots();
        setWeakSpots(data);
      } catch (err) {
        onNotify(getFriendlyErrorMessage(err), 'error');
      } finally {
        if (!silent) {
          setLoading(false);
        }
      }
    },
    [onNotify],
  );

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
    try {
      const updated = await api.toggleWeakSpotMaster(item.id, !item.mastered);
      setWeakSpots((prev) => prev.map((ws) => (ws.id === updated.id ? updated : ws)));
      onNotify(
        updated.mastered ? 'Oznaczono słaby punkt jako opanowany.' : 'Przywrócono słaby punkt do aktywnej nauki.',
        'success',
      );
    } catch (err) {
      onNotify(getFriendlyErrorMessage(err), 'error');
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
    <div className="studio-frame studio-enter vice-hairline-top flex h-full min-h-0 w-full flex-col overflow-hidden">
      {/* Pinned top header with segmented filter bar */}
      <header className="shrink-0 border-b border-[#E4E4E7] bg-white px-4 py-4 sm:px-6 sm:py-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[#6B7280]">
              TRYB 04 / ADAPTACYJNA NAUKA
            </div>
            <h1 className="mt-1 font-display text-xl font-bold tracking-tight text-[#09090B] sm:text-2xl">
              Rejestr powtarzających się błędów
            </h1>
            <p className="mt-0.5 text-xs leading-relaxed text-[#52525B]">
              Aktywne słabe punkty są automatycznie wplatane w nowe scenariusze Roleplay oraz serie Voice Drill. Dwie
              poprawne odpowiedzi z rzędu oznaczają wpis jako opanowany.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1 rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] p-1">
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
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-all ${
                  filter === mode
                    ? 'bg-[#09090B] text-white shadow-sm'
                    : 'text-[#52525B] hover:text-[#09090B]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </header>

      {/* Independently scrollable weak spots feed */}
      <section className="studio-scroll flex-1 min-h-0 overflow-y-auto bg-[#FAFAFA]/60 px-4 py-4 sm:px-6 sm:py-5">
        {loading ? (
          <div className="flex h-full min-h-[160px] items-center justify-center gap-2 text-xs text-[#6B7280]">
            <Loader2 className="h-4 w-4 animate-spin text-[#EC4899]" />
            <span className="font-mono uppercase tracking-[0.14em]">Ładowanie słabych punktów...</span>
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex h-full min-h-[160px] flex-col items-center justify-center rounded-2xl border border-[#E4E4E7] bg-white p-8 text-center">
            <p className="font-display text-sm font-semibold text-[#09090B]">Brak wpisów w tej zakładce</p>
            <p className="mt-1 max-w-sm text-xs leading-relaxed text-[#6B7280]">
              Błędy wykryte podczas rozmów Roleplay i treningu Voice Drill pojawią się tutaj automatycznie.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {filtered.map((item) => (
              <article
                key={item.id}
                className="studio-interactive-row studio-enter flex flex-col justify-between gap-4 rounded-2xl border border-[#E4E4E7] bg-white p-5 sm:flex-row sm:items-center"
              >
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded border border-[#E4E4E7] bg-[#FAFAFA] px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#18181B]">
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
                    <span className="font-mono text-xs text-[#A1A1AA]">-&gt;</span>
                    <span className="font-semibold text-emerald-800">{item.correctForm}</span>
                  </div>

                  <p className="text-xs leading-relaxed text-[#52525B]">{item.shortRulePl}</p>
                </div>

                <button
                  type="button"
                  onClick={() => void handleToggleMaster(item)}
                  disabled={togglingId === item.id}
                  className={`inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-medium disabled:opacity-45 ${
                    item.mastered
                      ? 'studio-ghost-btn border-[#E4E4E7] bg-white text-[#52525B] hover:text-[#09090B]'
                      : 'studio-droplet-btn border-[#09090B] bg-[#09090B] text-white'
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
      </section>
    </div>
  );
}
