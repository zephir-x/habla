import { useState, type SubmitEvent } from 'react';
import { ArrowRight, CheckCircle2, Languages, Loader2, Sparkles, X } from 'lucide-react';
import { api, getFriendlyErrorMessage } from '../api/client';
import { useI18n } from '../i18n/I18nContext';
import type { LanguageCheckResponse, MascotState } from '../types/api';
import { AnimatedEllipsisText } from './AnimatedEllipsisText';
import { AudioPlayer } from './AudioPlayer';
import { LiquidInkBackdrop } from './LiquidInkBackdrop';
import { MascotAvatar } from './MascotAvatar';
import type { NotificationVariant } from './NotificationDock';
import { InfoHint } from './StudioTooltip';

interface SmartCheckCardProps {
  isOwner: boolean;
  sandboxAvailable: boolean;
  onRefreshAuth: () => Promise<void>;
  onNotify: (message: string, variant?: NotificationVariant) => void;
}

const MAX_CHECK_LENGTH = 180;

// Bidirectional Spanish/UI quick-checker with Gemini FastTurn, 24h server cache, and lazy on-demand Lucia TTS playback.
export function SmartCheckCard({
  isOwner,
  sandboxAvailable,
  onRefreshAuth,
  onNotify,
}: SmartCheckCardProps) {
  const { lang, t } = useI18n();
  const [inputText, setInputText] = useState('');
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<LanguageCheckResponse | null>(null);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [audioLevel, setAudioLevel] = useState(0);

  const runCheck = async (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed || checking) {
      return;
    }

    if (!isOwner && !sandboxAvailable) {
      onNotify(t.guide.checkerDemoLimit, 'warning');
      return;
    }

    setChecking(true);
    try {
      const response = await api.checkLanguage({
        text: trimmed,
        uiLang: isOwner ? 'pl' : lang,
      });
      setResult(response);
      if (!response.cached) {
        void onRefreshAuth();
      }
    } catch (error) {
      onNotify(getFriendlyErrorMessage(error, lang), 'error');
    } finally {
      setChecking(false);
    }
  };

  const handleSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    void runCheck(inputText);
  };

  const mascotState: MascotState = checking
    ? 'thinking'
    : isSpeaking
      ? 'speaking'
      : result?.status === 'perfect'
        ? 'happy'
        : result?.status === 'rejected'
          ? 'waiting'
          : 'idle';

  const statusMeta = result
    ? result.status === 'perfect'
      ? { label: t.guide.checkerStatusPerfect, badgeClass: 'border-vice-violet/35 bg-vice-violet/8 text-vice-violet-deep' }
      : result.status === 'corrected'
        ? { label: t.guide.checkerStatusCorrected, badgeClass: 'border-vice-orange/35 bg-vice-orange/8 text-vice-orange-deep' }
        : result.status === 'translated'
          ? { label: t.guide.checkerStatusTranslated, badgeClass: 'border-vice-pink/35 bg-vice-pink/8 text-vice-pink-deep' }
          : { label: t.guide.checkerStatusRejected, badgeClass: 'border-hairline bg-surface-soft text-ink-muted' }
    : null;

  return (
    <section className="studio-frame vice-hairline-top relative overflow-hidden p-5 sm:p-6">
      <LiquidInkBackdrop />

      <div className="relative z-10 flex flex-col items-center gap-5 lg:flex-row lg:items-start lg:gap-6">
        {/* Compact reactive Lucia avatar anchored alongside the smart checker */}
        <div className="shrink-0">
          <MascotAvatar state={mascotState} audioLevel={audioLevel} compact />
        </div>

        <div className="min-w-0 w-full flex-1 space-y-3.5">
          <div className="flex flex-col items-center gap-1 text-center lg:items-start lg:text-left">
            <div className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-subtle">
              <Languages className="h-3.5 w-3.5 text-vice-pink" aria-hidden="true" />
              <span>{t.guide.checkerEyebrow}</span>
              <InfoHint
                heading={t.tooltips.smartCheckHeading}
                content={t.tooltips.smartCheckBody}
                ariaLabel={t.a11y.moreInfoAria(t.tooltips.smartCheckHeading)}
                preferredSide="bottom"
              />
            </div>
            <h2 className="font-display text-lg font-bold tracking-tight text-ink sm:text-xl">
              {t.guide.checkerTitle}
            </h2>
          </div>

          <form onSubmit={handleSubmit} className="space-y-2.5">
            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="relative flex-1">
                <input
                  type="text"
                  value={inputText}
                  maxLength={MAX_CHECK_LENGTH}
                  onChange={(event) => setInputText(event.target.value)}
                  placeholder={t.guide.checkerPlaceholder}
                  aria-label={t.guide.checkerTitle}
                  className="w-full rounded-xl border border-hairline bg-white/95 py-2.5 pr-16 pl-3.5 text-sm text-ink placeholder:text-ink-placeholder transition-colors focus:border-ink focus:outline-none"
                />
                <div className="pointer-events-none absolute top-1/2 right-3 flex -translate-y-1/2 items-center gap-1.5">
                  {inputText.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setInputText('');
                        setResult(null);
                      }}
                      aria-label={t.topicSelect.clearSearchAria}
                      className="pointer-events-auto rounded-full p-0.5 text-ink-icon transition-colors hover:text-ink"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}
                  <span className="font-mono text-[10px] tabular-nums text-ink-subtle">
                    {inputText.length}/{MAX_CHECK_LENGTH}
                  </span>
                </div>
              </div>

              <button
                type="submit"
                disabled={checking || inputText.trim().length === 0 || (!isOwner && !sandboxAvailable)}
                className="studio-btn-primary inline-flex shrink-0 items-center justify-center gap-2 px-5 py-2.5 text-sm"
              >
                {checking ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <AnimatedEllipsisText text={t.guide.checkerLoading} />
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" aria-hidden="true" />
                    <span>{t.guide.checkerSubmit}</span>
                  </>
                )}
              </button>
            </div>

            {/* One-click quick sample chips (label sits on its own centered line on mobile) */}
            <div className="flex flex-wrap items-center justify-center gap-1.5 lg:justify-start">
              <span className="w-full text-center font-mono text-[10px] uppercase tracking-wider text-ink-subtle sm:w-auto sm:text-left">
                {t.guide.checkerTryLabel}
              </span>
              {t.guide.checkerQuickSamples.map((sample) => (
                <button
                  key={sample}
                  type="button"
                  disabled={checking}
                  onClick={() => {
                    setInputText(sample);
                    void runCheck(sample);
                  }}
                  className="rounded-full border border-hairline bg-white/90 px-2.5 py-1 text-[11px] font-medium text-ink-muted transition-colors hover:border-vice-pink/40 hover:text-ink"
                >
                  {sample}
                </button>
              ))}
            </div>
          </form>

          {/* Evaluation / translation / playful rejection result panel */}
          {result && statusMeta && (
            <div
              role="status"
              aria-live="polite"
              className="studio-enter rounded-2xl border border-hairline bg-white/95 p-4 shadow-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider ${statusMeta.badgeClass}`}
                >
                  {result.status === 'perfect' && <CheckCircle2 className="h-3 w-3" aria-hidden="true" />}
                  <span>{statusMeta.label}</span>
                </span>

                {result.cached && (
                  <span className="font-mono text-[10px] uppercase tracking-wider text-ink-subtle">
                    {t.guide.checkerCachedTag}
                  </span>
                )}
              </div>

              {result.status === 'rejected' ? (
                <p className="mt-2.5 text-sm font-medium leading-relaxed text-ink">{result.note}</p>
              ) : (
                <div className="mt-3 space-y-3">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="rounded-xl border border-hairline bg-canvas p-3">
                      <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-subtle">
                        {t.guide.checkerSpanishLabel}
                      </div>
                      <p className="mt-1 font-display text-base font-bold text-ink sm:text-lg">
                        {result.correctedSpanish}
                      </p>
                      <div className="mt-2.5">
                        <AudioPlayer
                          spanishText={result.correctedSpanish}
                          isOwner={isOwner}
                          onSpeakingChange={setIsSpeaking}
                          onAudioLevelChange={setAudioLevel}
                          onError={(msg) => onNotify(msg, 'error')}
                        />
                      </div>
                    </div>

                    <div className="flex flex-col justify-between rounded-xl border border-hairline bg-canvas p-3">
                      <div>
                        <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-subtle">
                          {t.guide.checkerTranslationLabel}
                        </div>
                        <p className="mt-1 text-sm font-semibold text-ink sm:text-base">{result.translation}</p>
                      </div>

                      <div className="mt-2.5 border-t border-hairline pt-2">
                        <div className="font-mono text-[9.5px] font-semibold uppercase tracking-[0.14em] text-vice-pink">
                          {t.guide.checkerNoteLabel}
                        </div>
                        <p className="mt-0.5 text-xs leading-relaxed text-ink-muted">{result.note}</p>
                      </div>
                    </div>
                  </div>

                  {result.exampleEs && (
                    <div className="flex flex-col items-start justify-between gap-2 rounded-xl border border-vice-violet/25 bg-vice-violet/5 px-3.5 py-2.5 sm:flex-row sm:items-center">
                      <div className="min-w-0 space-y-0.5">
                        <div className="font-mono text-[9.5px] font-semibold uppercase tracking-[0.14em] text-vice-violet-deep">
                          {t.guide.checkerExampleLabel}
                        </div>
                        <p className="text-xs font-semibold text-ink sm:text-sm">{result.exampleEs}</p>
                        {result.exampleTranslation && (
                          <p className="inline-flex items-center gap-1 text-xs italic text-ink-muted">
                            <ArrowRight className="h-3 w-3 shrink-0 text-vice-pink" aria-hidden="true" />
                            <span>{result.exampleTranslation}</span>
                          </p>
                        )}
                      </div>
                      <div className="shrink-0">
                        <AudioPlayer
                          spanishText={result.exampleEs}
                          isOwner={isOwner}
                          onSpeakingChange={setIsSpeaking}
                          onAudioLevelChange={setAudioLevel}
                          onError={(msg) => onNotify(msg, 'error')}
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
