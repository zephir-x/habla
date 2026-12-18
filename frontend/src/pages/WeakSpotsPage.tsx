import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, CheckCircle2, Loader2, RotateCcw } from 'lucide-react';
import { api, getFriendlyErrorMessage } from '../api/client';
import { AnimatedEllipsisText } from '../components/AnimatedEllipsisText';
import type { NotificationVariant } from '../components/NotificationDock';
import { PaginationBar } from '../components/PaginationBar';
import { InfoHint } from '../components/StudioTooltip';
import { useI18n } from '../i18n/I18nContext';
import type { WeakSpotDto } from '../types/api';

interface WeakSpotsPageProps {
  isActive: boolean;
  onNotify: (message: string, variant?: NotificationVariant) => void;
}

type FilterMode = 'active' | 'mastered' | 'all';

const WEAK_SPOTS_PER_PAGE = 8;

const FILTER_TABS: readonly { value: FilterMode; label: string; offsetClass: string }[] = [
  { value: 'active', label: 'Aktywne', offsetClass: 'translate-x-0' },
  { value: 'mastered', label: 'Opanowane', offsetClass: 'translate-x-full' },
  { value: 'all', label: 'Wszystkie', offsetClass: 'translate-x-[200%]' },
];

// Flat editorial Owner-only WeakSpots list matching Start chapter 04 (gliding underline tabs, streak bars, zero card-in-card).
export function WeakSpotsPage({ isActive, onNotify }: WeakSpotsPageProps) {
  const { t } = useI18n();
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
        updated.mastered ? 'Oznaczono wpis jako opanowany.' : 'Przywrócono wpis do aktywnej nauki.',
        'success',
      );
    } catch (err) {
      onNotify(getFriendlyErrorMessage(err), 'error');
    } finally {
      setTogglingId(null);
    }
  };

  const activeCount = useMemo(() => weakSpots.filter((w) => !w.mastered).length, [weakSpots]);
  const masteredCount = weakSpots.length - activeCount;

  const counts: Record<FilterMode, number> = {
    active: activeCount,
    mastered: masteredCount,
    all: weakSpots.length,
  };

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
  const activeTabMeta = FILTER_TABS.find((tab) => tab.value === filter) ?? FILTER_TABS[0];

  const handleFilterChange = (nextFilter: FilterMode) => {
    setFilter(nextFilter);
    setCurrentPage(1);
  };

  const handlePageChange = (nextPage: number) => {
    setCurrentPage(nextPage);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="space-y-6 pt-2 sm:space-y-8 sm:pt-4">
      {/* Minimal open-canvas header */}
      <header className="flex flex-col items-center justify-between gap-4 text-center md:flex-row md:items-end md:text-left">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 font-mono text-[10px] font-semibold tracking-[0.18em] uppercase text-ink-subtle sm:text-[11px]">
            <span className="h-1.5 w-1.5 rounded-full vice-gradient-bg" aria-hidden="true" />
            <span>Dziennik wtop</span>
            <InfoHint
              heading="Reguła opanowania i retencja"
              content="Każdy błąd trafia tutaj automatycznie i podnosi priorytet powtórek. Dwie poprawne odpowiedzi z rzędu w Treningu oznaczają wpis jako opanowany. Nieaktywne wpisy starsze niż 14 dni sprzątają się automatycznie."
              ariaLabel="Więcej informacji o regule wtop"
              preferredSide="bottom"
            />
          </div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">Wtopy</h1>
        </div>

        {/* Gliding Vice underline filter tabs (matching Studio's mode bar) */}
        <div
          role="tablist"
          aria-label="Filtruj listę wtop"
          className="relative grid w-full max-w-md grid-cols-3 border-b border-hairline md:w-88"
        >
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute bottom-0 left-0 h-0.5 w-1/3 vice-gradient-bg transition-transform duration-350 ease-[cubic-bezier(0.22,1,0.36,1)] ${activeTabMeta.offsetClass}`}
          />
          {FILTER_TABS.map((tab) => {
            const selected = tab.value === filter;
            return (
              <button
                key={tab.value}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => handleFilterChange(tab.value)}
                className={`inline-flex items-center justify-center gap-1.5 px-2 py-2.5 text-xs font-medium whitespace-nowrap transition-colors ${
                  selected ? 'text-ink' : 'text-ink-faint hover:text-ink-strong'
                }`}
              >
                <span>{tab.label}</span>
                <span className={`font-mono text-[10.5px] tabular-nums ${selected ? 'text-vice-pink' : 'text-ink-icon'}`}>
                  {counts[tab.value]}
                </span>
              </button>
            );
          })}
        </div>
      </header>

      {/* Flat hairline-divided slip-up list */}
      <section>
        {loading ? (
          <div className="flex min-h-48 items-center justify-center gap-2 border-t border-hairline text-xs text-ink-subtle">
            <Loader2 className="h-4 w-4 animate-spin text-vice-pink" />
            <span className="font-mono tracking-[0.16em] uppercase">
              <AnimatedEllipsisText text="Ładowanie wpisów..." />
            </span>
          </div>
        ) : paginatedItems.length === 0 ? (
          <div className="flex min-h-48 flex-col items-center justify-center border-y border-hairline px-4 py-12 text-center">
            <p className="font-display text-base font-semibold text-ink">Czyste konto w tej zakładce</p>
            <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-pretty text-ink-subtle">
              Potknięcia z Rozmowy i Treningu pojawiają się tutaj automatycznie.
            </p>
          </div>
        ) : (
          <div key={`${filter}-${safePage}`} className="studio-enter divide-y divide-hairline border-y border-hairline">
            {paginatedItems.map((item) => {
              const streak = item.mastered ? 2 : Math.min(2, Math.max(0, item.correctStreak));
              const railColor = item.mastered
                ? 'border-vice-violet'
                : streak === 1
                  ? 'border-vice-orange'
                  : 'border-hairline-strong';

              return (
                <article
                  key={item.id}
                  className={`flex flex-col justify-between gap-4 border-l-2 bg-canvas/55 py-4 pr-2 pl-4 transition-colors hover:bg-canvas sm:flex-row sm:items-center sm:gap-6 sm:py-5 sm:pr-4 sm:pl-5 ${railColor}`}
                >
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-[10px] tracking-[0.14em] uppercase text-ink-subtle">
                      <span className="font-semibold text-ink-strong">
                        {t.categories[item.category] ?? item.category}
                      </span>
                      <span className="studio-nav-slash h-2.5!" aria-hidden="true" />
                      <span className="tabular-nums">Błędy: {item.errorCount}</span>
                      <span className="studio-nav-slash h-2.5!" aria-hidden="true" />
                      <span className={`tabular-nums ${item.mastered ? 'font-semibold vice-gradient-text' : ''}`}>
                        {item.mastered ? '2 / 2 Opanowane' : `${streak} / 2 Seria`}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 font-display text-[15px] font-semibold sm:text-base">
                      <span className="text-vice-pink-deep line-through decoration-vice-pink/55">
                        {item.userMistake}
                      </span>
                      <ArrowRight className="h-3.5 w-3.5 shrink-0 text-ink-icon" aria-hidden="true" />
                      <span className={item.mastered ? 'text-vice-violet-deep' : 'text-ink'}>{item.correctForm}</span>
                    </div>

                    <p className="max-w-2xl text-xs leading-relaxed text-pretty text-ink-muted">{item.shortRulePl}</p>

                    <div className="h-1 w-28 overflow-hidden rounded-full bg-hairline/80" aria-hidden="true">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          item.mastered ? 'vice-gradient-bg' : 'bg-vice-orange'
                        }`}
                        style={{ width: `${(streak / 2) * 100}%` }}
                      />
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleToggleMaster(item)}
                    disabled={togglingId === item.id}
                    className={`inline-flex w-full shrink-0 items-center justify-center gap-1.5 px-4 py-2 text-xs sm:w-auto ${
                      item.mastered ? 'studio-btn-secondary' : 'studio-btn-primary'
                    }`}
                  >
                    {togglingId === item.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : item.mastered ? (
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>{item.mastered ? 'Przywróć' : 'Opanowane'}</span>
                  </button>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {filtered.length > WEAK_SPOTS_PER_PAGE && (
        <PaginationBar
          currentPage={safePage}
          totalItems={filtered.length}
          pageSize={WEAK_SPOTS_PER_PAGE}
          onPageChange={handlePageChange}
        />
      )}
    </div>
  );
}
