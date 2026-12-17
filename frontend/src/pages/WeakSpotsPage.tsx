import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, Loader2, RotateCcw } from 'lucide-react';
import { api, getFriendlyErrorMessage } from '../api/client';
import { AnimatedEllipsisText } from '../components/AnimatedEllipsisText';
import { LiquidInkBackdrop } from '../components/LiquidInkBackdrop';
import type { NotificationVariant } from '../components/NotificationDock';
import { PaginationBar } from '../components/PaginationBar';
import { SegmentedControl, type SegmentedOption } from '../components/SegmentedControl';
import { InfoHint } from '../components/StudioTooltip';
import type { WeakSpotDto } from '../types/api';

interface WeakSpotsPageProps {
  isActive: boolean;
  onNotify: (message: string, variant?: NotificationVariant) => void;
}

type FilterMode = 'active' | 'mastered' | 'all';

const WEAK_SPOTS_PER_PAGE = 8;

const CATEGORY_LABELS: Record<string, string> = {
  article: 'Rodzajnik',
  conjugation: 'Odmiana',
  preposition: 'Przyimek',
  accent: 'Akcent',
  vocabulary: 'Słownictwo',
  word_order: 'Szyk zdania',
};

// Open-canvas WeakSpots studio with transparent page header, gliding segmented filter tabs, and natural full-page pagination.
export function WeakSpotsPage({ isActive, onNotify }: WeakSpotsPageProps) {
  const [weakSpots, setWeakSpots] = useState<WeakSpotDto[]>([]);
  const [filter, setFilter] = useState<FilterMode>('active');
  const [currentPage, setCurrentPage] = useState(1);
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

  const filterOptions = useMemo<readonly SegmentedOption<FilterMode>[]>(
    () => [
      { value: 'active', label: `Aktywne (${activeCount})` },
      { value: 'mastered', label: `Opanowane (${masteredCount})` },
      { value: 'all', label: `Wszystkie (${weakSpots.length})` },
    ],
    [activeCount, masteredCount, weakSpots.length],
  );

  const filtered = useMemo(
    () =>
      weakSpots.filter((item) => {
        if (filter === 'active') {
          return !item.mastered;
        }
        if (filter === 'mastered') {
          return item.mastered;
        }
        return true;
      }),
    [filter, weakSpots],
  );

  const totalPages = Math.max(1, Math.ceil(filtered.length / WEAK_SPOTS_PER_PAGE));
  const safePage = Math.min(currentPage, totalPages);
  const pageStart = (safePage - 1) * WEAK_SPOTS_PER_PAGE;
  const paginatedItems = filtered.slice(pageStart, pageStart + WEAK_SPOTS_PER_PAGE);

  const handleFilterChange = (nextFilter: FilterMode) => {
    setFilter(nextFilter);
    setCurrentPage(1);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handlePageChange = (nextPage: number) => {
    setCurrentPage(nextPage);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Open editorial header directly over static background pattern with gliding segmented filter */}
      <header className="flex flex-col items-center justify-between gap-4 text-center md:flex-row md:items-end md:text-left">
        <div className="flex max-w-xl flex-col items-center space-y-2 md:items-start">
          <div className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-subtle sm:text-[11px]">
            <span>LISTA DO DOPRACOWANIA</span>
            <InfoHint
              heading="Reguła opanowania i retencja"
              content="Każdy błąd trafia tutaj automatycznie i podnosi priorytet powtórek. 2 poprawne odpowiedzi z rzędu w Treningu oznaczają wpis jako opanowany. Nieaktywne wpisy starsze niż 14 dni sprzątają się automatycznie w tle."
              ariaLabel="Więcej informacji o regule słabych punktów"
              preferredSide="bottom"
            />
          </div>
          <h1 className="font-display text-xl font-bold tracking-tight text-ink sm:text-3xl">
            Na czym najczęściej się wykładasz
          </h1>
          <div className="h-0.5 w-16 rounded-full vice-gradient-flow" aria-hidden="true" />
          <p className="pt-0.5 text-xs leading-relaxed text-ink-muted">
            Potknięcia wyłapane w Rozmowie i Treningu lądują tutaj automatycznie, żeby Lucia mogła sprytnie podrzucać
            je w kolejnych sesjach. Dwie dobre odpowiedzi z rzędu w Treningu i wpis sam przeskakuje do opanowanych.
          </p>
        </div>

        <SegmentedControl options={filterOptions} value={filter} onChange={handleFilterChange} />
      </header>

      {/* Open-canvas paginated weak spots cards */}
      <section>
        {loading ? (
          <div className="studio-frame flex min-h-50 items-center justify-center gap-2 text-xs text-ink-subtle">
            <Loader2 className="h-4 w-4 animate-spin text-vice-pink" />
            <span className="font-mono uppercase tracking-[0.14em]">
              <AnimatedEllipsisText text="Ładowanie słabych punktów..." />
            </span>
          </div>
        ) : paginatedItems.length === 0 ? (
          <div className="studio-frame flex min-h-50 flex-col items-center justify-center p-8 text-center">
            <p className="font-display text-sm font-semibold text-ink">Czyste konto w tej zakładce</p>
            <p className="mt-1 max-w-sm text-xs leading-relaxed text-ink-subtle">
              Gdy przytrafi się potknięcie w Rozmowie albo Treningu, zapisze się tutaj automatycznie - nie trzeba nic
              dodawać ręcznie.
            </p>
          </div>
        ) : (
          <div key={`${filter}-${safePage}`} className="studio-enter space-y-3.5">
            {paginatedItems.map((item) => (
              <article
                key={item.id}
                className="studio-frame studio-interactive-row relative flex flex-col items-center justify-between gap-3.5 p-4 text-center sm:flex-row sm:items-center sm:gap-4 sm:p-5 sm:text-left"
              >
                <LiquidInkBackdrop subtle />
                <div className="relative z-10 w-full space-y-2">
                  <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
                    <span className="rounded border border-hairline bg-canvas px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-ink-strong">
                      {CATEGORY_LABELS[item.category] ?? item.category}
                    </span>
                    <span className="font-mono text-[11px] text-ink-subtle">
                      Błędów: <strong className="text-ink">{item.errorCount}</strong>
                    </span>
                    <span className="font-mono text-[11px] text-ink-subtle">
                      Seria: <strong className="text-ink">{item.correctStreak} / 2</strong>
                    </span>
                    {item.mastered && (
                      <span className="rounded-full border border-vice-violet/35 bg-vice-violet/8 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-vice-violet-deep">
                        OPANOWANE
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-baseline justify-center gap-2 text-sm sm:justify-start">
                    <span className="text-vice-pink-deep line-through decoration-vice-pink/50">{item.userMistake}</span>
                    <span className="font-mono text-xs text-ink-icon">-&gt;</span>
                    <span className="font-semibold text-vice-violet-deep">{item.correctForm}</span>
                  </div>

                  <p className="text-xs leading-relaxed text-ink-muted">{item.shortRulePl}</p>
                </div>

                <button
                  type="button"
                  onClick={() => void handleToggleMaster(item)}
                  disabled={togglingId === item.id}
                  className={`relative z-10 inline-flex w-full shrink-0 items-center justify-center gap-1.5 px-4 py-2 text-xs sm:w-auto ${
                    item.mastered ? 'studio-btn-secondary' : 'studio-btn-primary'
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

      {/* Standalone pagination card (auto-hidden when <= 1 page) */}
      {filtered.length > WEAK_SPOTS_PER_PAGE && (
        <footer className="studio-frame overflow-hidden">
          <PaginationBar
            currentPage={safePage}
            totalItems={filtered.length}
            pageSize={WEAK_SPOTS_PER_PAGE}
            onPageChange={handlePageChange}
          />
        </footer>
      )}
    </div>
  );
}
