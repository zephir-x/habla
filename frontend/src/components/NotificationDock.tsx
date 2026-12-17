import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import { AnimatedEllipsisText } from './AnimatedEllipsisText';

export type NotificationVariant = 'error' | 'success' | 'info' | 'warning';

export interface AppNotification {
  id: string;
  variant: NotificationVariant;
  message: string;
  durationMs: number;
}

interface NotificationDockProps {
  notifications: AppNotification[];
  onDismiss: (id: string) => void;
}

// Centered global notification overlay anchored right below the sticky navbar with zero layout shift.
export function NotificationDock({ notifications, onDismiss }: NotificationDockProps) {
  const { lang } = useI18n();
  if (notifications.length === 0) {
    return null;
  }

  return (
    <div
      className="pointer-events-none fixed top-25.5 left-1/2 z-40 flex w-[calc(100%-1.75rem)] max-w-xl -translate-x-1/2 flex-col items-center gap-2 md:top-17.5"
      role="region"
      aria-live="polite"
      aria-label={lang === 'en' ? 'App notifications' : 'Powiadomienia aplikacji'}
    >
      {notifications.map((item) => {
        const accentClass =
          item.variant === 'error'
            ? 'bg-vice-pink'
            : item.variant === 'warning'
              ? 'bg-vice-orange'
              : item.variant === 'success'
                ? 'vice-gradient-bg'
                : 'bg-ink-strong';

        const iconColor =
          item.variant === 'error'
            ? 'text-vice-pink'
            : item.variant === 'warning'
              ? 'text-vice-orange'
              : item.variant === 'success'
                ? 'text-vice-violet'
                : 'text-ink-strong';

        return (
          <div
            key={item.id}
            className="studio-toast-enter pointer-events-auto relative w-full overflow-hidden rounded-xl border border-hairline-strong bg-white/95 shadow-[0_14px_34px_-14px_rgba(9,9,11,0.32)]"
          >
            <div className={`absolute top-0 bottom-0 left-0 w-1 ${accentClass}`} aria-hidden="true" />

            <div className="flex items-start gap-3 py-3 pr-3 pl-4">
              <div className={`mt-0.5 shrink-0 ${iconColor}`}>
                {item.variant === 'error' || item.variant === 'warning' ? (
                  <AlertCircle className="h-4 w-4" />
                ) : item.variant === 'success' ? (
                  <CheckCircle2 className="h-4 w-4" />
                ) : (
                  <Info className="h-4 w-4" />
                )}
              </div>

              <p className="flex-1 text-xs leading-relaxed font-medium text-ink sm:text-[13px]">
                <AnimatedEllipsisText text={item.message} />
              </p>

              <button
                type="button"
                onClick={() => onDismiss(item.id)}
                aria-label={lang === 'en' ? 'Dismiss notice' : 'Zamknij komunikat'}
                className="shrink-0 rounded-lg p-1 text-ink-subtle transition-colors hover:bg-surface-soft hover:text-ink"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            {item.durationMs > 0 && (
              <div className="h-0.5 w-full bg-surface-soft">
                <div
                  className={`h-full animate-toast-timer ${accentClass}`}
                  style={{ animationDuration: `${item.durationMs}ms` }}
                />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
