import { useEffect, useState, type FormEvent } from 'react';
import { Loader2, Lock, X } from 'lucide-react';
import { api, getFriendlyErrorMessage } from '../api/client';

interface OwnerLoginModalProps {
  isOpen: boolean;
  onClose: () => void;
  onUnlocked: () => Promise<void>;
}

// Discreet Owner Vault unlock modal authenticating against POST /api/auth/login.
export function OwnerLoginModal({ isOpen, onClose, onUnlocked }: OwnerLoginModalProps) {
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
      setError(getFriendlyErrorMessage(err));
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
              Odblokuj Tryb Właściciela
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Zamknij"
            className="rounded-lg p-1 text-[#6B7280] transition-colors hover:bg-[#F4F4F5] hover:text-[#09090B]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4 p-5">
          <p className="text-xs leading-relaxed text-[#52525B]">
            Tryb Właściciela odblokowuje import własnych notatek PDF, historię sesji, śledzenie słabych punktów i znosi
            limity trybu Demo.
          </p>

          <div className="space-y-1.5">
            <label
              htmlFor="owner-password-input"
              className="block font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-[#6B7280]"
            >
              HASŁO WŁAŚCICIELA
            </label>
            <input
              id="owner-password-input"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoFocus
              autoComplete="current-password"
              placeholder="Wpisz hasło..."
              className="w-full rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] px-3.5 py-2.5 text-sm text-[#09090B] outline-none transition-colors focus:border-[#09090B] focus:bg-white"
            />
          </div>

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="studio-ghost-btn rounded-xl border border-[#E4E4E7] bg-white px-4 py-2 text-xs font-medium text-[#52525B] hover:text-[#09090B]"
            >
              Anuluj
            </button>
            <button
              type="submit"
              disabled={submitting || !password.trim()}
              className="studio-droplet-btn inline-flex items-center gap-2 rounded-xl bg-[#09090B] px-4 py-2 text-xs font-medium text-white disabled:opacity-45"
            >
              {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>Odblokuj</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
