import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

function detectFallbackLang(): 'pl' | 'en' {
  try {
    const saved = localStorage.getItem('habla_demo_lang_v1');
    if (saved === 'en' || saved === 'pl') {
      return saved;
    }
  } catch {
    // Ignore storage access errors.
  }

  if (typeof navigator !== 'undefined' && navigator.language) {
    return navigator.language.toLowerCase().startsWith('pl') ? 'pl' : 'en';
  }

  return 'pl';
}

// Top-level crash guard preventing blank screens and offering a clean one-click recovery reset.
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Habla runtime UI error:', error, info.componentStack);
  }

  private handleRecover = (): void => {
    try {
      sessionStorage.removeItem('habla_sandbox_roleplay_v1');
      sessionStorage.removeItem('habla_drill_session_v1');
      sessionStorage.removeItem('habla_active_pdf_job_v1');
    } catch {
      // Ignore storage cleanup errors.
    }
    window.location.reload();
  };

  render(): ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const isEn = detectFallbackLang() === 'en';

    return (
      <main className="relative flex min-h-dvh items-center justify-center bg-canvas px-4 py-10 text-ink">
        <div
          className="pointer-events-none fixed inset-0 -z-10"
          style={{
            background:
              'radial-gradient(circle at 50% 0%, rgba(236, 72, 153, 0.08), rgba(139, 92, 246, 0.04) 38%, transparent 70%)',
          }}
          aria-hidden="true"
        />
        <div className="studio-frame vice-hairline-top w-full max-w-md overflow-hidden p-6 text-center sm:p-7">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-surface-soft">
            <img src="/logo.webp" alt="Habla" width={28} height={28} className="h-7 w-7 object-contain" />
          </div>
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-vice-pink">
            {isEn ? 'Unexpected UI interruption' : 'Nieoczekiwany błąd interfejsu'}
          </p>
          <h1 className="mt-2 font-display text-lg font-bold tracking-tight text-ink sm:text-xl">
            {isEn ? 'Something tripped in the browser' : 'Coś się potknęło w przeglądarce'}
          </h1>
          <p className="mt-2 text-xs leading-relaxed text-ink-muted sm:text-sm">
            {isEn
              ? 'Your saved materials and database are untouched. Reset the temporary browser view and reload to continue.'
              : 'Twoje materiały i baza danych są bezpieczne. Wyczyść tymczasowy stan przeglądarki i odśwież stronę, aby wrócić do ćwiczeń.'}
          </p>
          <button
            type="button"
            onClick={this.handleRecover}
            className="studio-btn-primary mt-6 inline-flex w-full items-center justify-center px-5 py-2.5 text-sm sm:w-auto"
          >
            {isEn ? 'Reset view and reload' : 'Zresetuj widok i odśwież'}
          </button>
        </div>
      </main>
    );
  }
}
