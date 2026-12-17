import { Fragment } from 'react';
import { ArrowUp, ArrowUpRight } from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import type { AppTab } from '../types/api';
import { StudioTooltip } from './StudioTooltip';

interface FooterNavItem {
  id: AppTab;
  label: string;
}

interface StudioFooterProps {
  items: readonly FooterNavItem[];
  activeTab: AppTab;
  isOwner: boolean;
  onNavigate: (tab: AppTab) => void;
}

// Single-row minimalist editorial footer matching Habla navbar rhythm, quick mode jumps, GitHub link, and Back-to-Top action.
export function StudioFooter({ items, activeTab, isOwner, onNavigate }: StudioFooterProps) {
  const { t } = useI18n();

  const handleScrollTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <footer data-studio-footer="true" className="relative mt-auto border-t border-hairline bg-white/95">
      {/* Subtle centered Vice accent strip echoing active studio cards */}
      <div
        className="pointer-events-none absolute top-0 left-1/2 h-0.5 w-28 -translate-x-1/2 rounded-full vice-gradient-flow opacity-80"
        aria-hidden="true"
      />

      <div
        data-studio-footer-inner="true"
        className="mx-auto flex w-full max-w-5xl flex-col items-center justify-between gap-4 px-3.5 py-5 text-center sm:px-6 md:flex-row md:text-left"
      >
        {/* Brand lockup + vertically centered 2-line tagline & active mode indicator */}
        <div className="flex flex-wrap items-center justify-center gap-3 md:justify-start">
          <div className="flex items-center gap-2">
            <img
              src="/logo.webp"
              alt={t.a11y.logoAlt}
              width={24}
              height={24}
              decoding="async"
              className="h-6 w-6 shrink-0 object-contain"
            />
            <span className="habla-wordmark pr-1 text-[20px] leading-none select-none">Habla</span>
          </div>

          <span className="studio-nav-slash h-5!" aria-hidden="true" />

          <div className="flex flex-col items-center justify-center gap-0.5 text-center leading-tight md:items-start md:text-left">
            <span className="font-handwritten text-[12px] text-ink-muted">{t.footer.tagline}</span>
            <span className="inline-flex items-center gap-1.5 font-mono text-[9.5px] font-medium uppercase tracking-[0.12em] text-ink-subtle">
              <span className="h-1.5 w-1.5 rounded-full vice-gradient-flow" aria-hidden="true" />
              <span>{isOwner ? t.footer.ownerMeta : t.footer.demoMeta}</span>
            </span>
          </div>
        </div>

        {/* Quick mode switcher with matching diagonal slashes */}
        <nav
          aria-label={t.footer.navAria}
          className="flex flex-wrap items-center justify-center gap-y-1.5"
        >
          {items.map((item, idx) => {
            const isActive = item.id === activeTab;
            return (
              <Fragment key={item.id}>
                {idx > 0 && <span className="studio-nav-slash mx-2.5 h-3!" aria-hidden="true" />}
                <button
                  type="button"
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => onNavigate(item.id)}
                  className={`text-xs font-medium transition-colors duration-200 ${
                    isActive ? 'text-ink' : 'text-ink-subtle hover:text-ink'
                  }`}
                >
                  {item.label}
                </button>
              </Fragment>
            );
          })}
        </nav>

        {/* Utility actions: uniform neutral icons turning Vice pink on hover */}
        <div className="flex items-center gap-2">
          <StudioTooltip content={t.footer.githubTooltip} preferredSide="top">
            <a
              href="https://github.com/zephir-x/habla"
              target="_blank"
              rel="noopener noreferrer"
              className="studio-btn-secondary group inline-flex h-8.5 items-center gap-1 px-3 text-xs text-ink"
            >
              <span>{t.footer.githubLabel}</span>
              <ArrowUpRight
                className="h-3.5 w-3.5 text-ink-icon transition-all duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-vice-pink"
                aria-hidden="true"
              />
            </a>
          </StudioTooltip>

          <StudioTooltip content={t.footer.backToTopTooltip} preferredSide="top">
            <button
              type="button"
              onClick={handleScrollTop}
              className="studio-btn-secondary group inline-flex h-8.5 items-center gap-1.5 px-3 text-xs text-ink"
            >
              <ArrowUp
                className="h-3.5 w-3.5 text-ink-icon transition-all duration-200 group-hover:-translate-y-0.5 group-hover:text-vice-pink"
                aria-hidden="true"
              />
              <span>{t.footer.backToTop}</span>
            </button>
          </StudioTooltip>
        </div>
      </div>
    </footer>
  );
}
