import { ArrowUp, ArrowUpRight } from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import { StudioTooltip } from './StudioTooltip';

const EXTERNAL_LINKS = [
  { href: 'https://github.com/zephir-x/habla', key: 'github' },
  { href: 'https://www.linkedin.com/in/kacper-gumulak-dev/', key: 'linkedin' },
] as const;

interface StudioFooterProps {
  onGoHome: () => void;
}

// Compact single-row editorial footer keeping navbar routes deduplicated: brand + tagline left, GitHub / LinkedIn / top right.
export function StudioFooter({ onGoHome }: StudioFooterProps) {
  const { t } = useI18n();

  const handleScrollTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <footer data-studio-footer="true" className="relative mt-auto border-t border-hairline bg-white/98">
      {/* Subtle centered Vice filament matching the sticky navbar */}
      <div
        className="pointer-events-none absolute top-0 left-1/2 h-px w-56 -translate-x-1/2 bg-linear-to-r from-transparent via-vice-pink/55 to-transparent sm:w-80"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -top-px left-1/2 h-0.5 w-16 -translate-x-1/2 rounded-full vice-gradient-flow opacity-90"
        aria-hidden="true"
      />

      <div
        data-studio-footer-inner="true"
        className="mx-auto flex w-full max-w-3xl flex-col items-center justify-between gap-3 px-4 py-4 text-center sm:flex-row sm:px-6 sm:py-4.5 sm:text-left"
      >
        <div className="flex flex-wrap items-center justify-center gap-3 sm:justify-start">
          <button
            type="button"
            onClick={onGoHome}
            className="group flex shrink-0 items-center gap-2 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-vice-pink/50"
          >
            <img
              src="/logo.webp"
              alt={t.a11y.logoAlt}
              width={24}
              height={24}
              decoding="async"
              className="h-6 w-6 shrink-0 object-contain transition-transform duration-300 group-hover:scale-105"
            />
            <span className="habla-wordmark pr-1 text-[21px] leading-none select-none">Habla</span>
          </button>

          <span className="studio-nav-slash h-4!" aria-hidden="true" />

          <span className="font-handwritten text-[14px] leading-none text-ink-muted">{t.footer.tagline}</span>
        </div>

        <div className="flex items-center gap-3">
          {EXTERNAL_LINKS.map((link) => {
            const label = link.key === 'github' ? t.footer.githubLabel : t.footer.linkedinLabel;
            const tooltip = link.key === 'github' ? t.footer.githubTooltip : t.footer.linkedinTooltip;
            return (
              <div key={link.key} className="inline-flex items-center gap-3">
                <StudioTooltip content={tooltip} preferredSide="top">
                  <a
                    href={link.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group inline-flex items-center gap-1 py-1 text-xs font-medium text-ink-subtle transition-colors duration-200 hover:text-ink"
                  >
                    <span>{label}</span>
                    <ArrowUpRight
                      className="h-3.5 w-3.5 text-ink-icon transition-all duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-vice-pink"
                      aria-hidden="true"
                    />
                  </a>
                </StudioTooltip>
                <span className="studio-nav-slash h-3!" aria-hidden="true" />
              </div>
            );
          })}

          <StudioTooltip content={t.footer.backToTopTooltip} preferredSide="top">
            <button
              type="button"
              onClick={handleScrollTop}
              className="group inline-flex items-center gap-1 py-1 text-xs font-medium text-ink-subtle transition-colors duration-200 hover:text-ink"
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
