import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';

interface PaginationBarProps {
  currentPage: number;
  totalItems: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  compact?: boolean;
}

// Universal studio pagination bar with compact page range indicators and obsidian active state.
export function PaginationBar({
  currentPage,
  totalItems,
  pageSize,
  onPageChange,
  compact = false,
}: PaginationBarProps) {
  const { t } = useI18n();
  const totalPages = Math.ceil(totalItems / pageSize);
  if (totalPages <= 1) {
    return null;
  }

  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const startItem = (safePage - 1) * pageSize + 1;
  const endItem = Math.min(totalItems, safePage * pageSize);

  const visiblePages = buildVisiblePageNumbers(safePage, totalPages);

  return (
    <div
      className={`flex w-full flex-col items-center justify-center gap-2.5 text-center sm:flex-row sm:justify-between sm:gap-3 sm:text-left ${
        compact ? 'px-3 py-3 sm:px-5' : 'px-0 py-2.5 sm:px-6'
      }`}
    >
      <span className="block w-full text-center font-mono text-[11px] tabular-nums text-ink-subtle sm:w-auto sm:text-left">
        {t.pagination.range(startItem, endItem, totalItems)}
      </span>

      <div className="flex w-full flex-wrap items-center justify-center gap-1 sm:w-auto">
        <button
          type="button"
          onClick={() => onPageChange(safePage - 1)}
          disabled={safePage <= 1}
          aria-label={t.pagination.prevAria}
          className="studio-btn-secondary inline-flex h-8 w-8 items-center justify-center p-0"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
        </button>

        {visiblePages.map((entry, idx) =>
          entry === 'ellipsis' ? (
            <span key={`e-${idx}`} className="px-1.5 font-mono text-xs text-ink-placeholder">
              /
            </span>
          ) : (
            <button
              key={entry}
              type="button"
              onClick={() => onPageChange(entry)}
              aria-current={entry === safePage ? 'page' : undefined}
              className={`inline-flex h-8 min-w-8 items-center justify-center px-2 font-mono text-xs ${
                entry === safePage ? 'studio-btn-primary' : 'studio-btn-secondary'
              }`}
            >
              {entry}
            </button>
          ),
        )}

        <button
          type="button"
          onClick={() => onPageChange(safePage + 1)}
          disabled={safePage >= totalPages}
          aria-label={t.pagination.nextAria}
          className="studio-btn-secondary inline-flex h-8 w-8 items-center justify-center p-0"
        >
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

function buildVisiblePageNumbers(current: number, total: number): (number | 'ellipsis')[] {
  if (total <= 5) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }

  const pages: (number | 'ellipsis')[] = [1];
  const windowStart = Math.max(2, current - 1);
  const windowEnd = Math.min(total - 1, current + 1);

  if (windowStart > 2) {
    pages.push('ellipsis');
  }
  for (let p = windowStart; p <= windowEnd; p++) {
    pages.push(p);
  }
  if (windowEnd < total - 1) {
    pages.push('ellipsis');
  }
  pages.push(total);
  return pages;
}
