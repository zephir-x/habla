import { useEffect, useState, type FormEvent } from 'react';
import { Loader2, Lock, X } from 'lucide-react';
import { api, getFriendlyErrorMessage } from '../api/client';
import { useI18n } from '../i18n/I18nContext';

interface OwnerLoginModalProps {
  isOpen: boolean;
  onClose: () => void;
  onUnlocked: () => Promise<void>;
}

// Discreet Owner Vault unlock modal authenticating against POST /api/auth/login.
export function OwnerLoginModal({ isOpen, onClose, onUnlocked }: OwnerLoginModalProps) {
  const { lang, t } = useI18n();
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) {
    return null;
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!password.trim() || submitting) {
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await api.loginOwner(password);
      setPassword('');
      await onUnlocked();
      onClose();
    } catch (err) {
      setError(getFriendlyErrorMessage(err, lang));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#09090B]/45 px-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="owner-login-title"
      onClick={onClose}
    >
      <div
        className="studio-frame studio-enter vice-hairline-top w-full max-w-sm overflow-hidden"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#E4E4E7] px-5 py-4">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#09090B] text-white">
              <Lock className="h-3.5 w-3.5" />
            </span>
            <h2 id="owner-login-title" className="font-display text-sm font-semibold text-[#09090B]">
              {t.ownerModal.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.ownerModal.closeAria}
            className="rounded-lg p-1 text-[#6B7280] transition-colors hover:bg-[#F4F4F5] hover:text-[#09090B]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4 p-5">
          <p className="text-xs leading-relaxed text-[#52525B]">{t.ownerModal.description}</p>

          <div className="space-y-1.5">
            <label
              htmlFor="owner-password-input"
              className="block font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-[#6B7280]"
            >
              {t.ownerModal.passwordLabel}
            </label>
            <input
              id="owner-password-input"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoFocus
              autoComplete="current-password"
              placeholder={t.ownerModal.passwordPlaceholder}
              className="w-full rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] px-3.5 py-2.5 text-sm text-[#09090B] outline-none transition-colors focus:border-[#09090B] focus:bg-white"
            />
          </div>

          {error && (
            <div className="rounded-xl border border-[#EC4899]/35 bg-[#EC4899]/[0.07] px-3 py-2 text-xs font-medium text-[#9D174D]">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="studio-btn-secondary px-4 py-2 text-xs"
            >
              {t.ownerModal.cancel}
            </button>
            <button
              type="submit"
              disabled={submitting || !password.trim()}
              className="studio-btn-primary inline-flex items-center gap-2 px-4 py-2 text-xs"
            >
              {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>{t.ownerModal.unlock}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
