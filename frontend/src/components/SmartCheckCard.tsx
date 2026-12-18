import { useState, type SubmitEvent } from 'react';
import { ArrowRight, CheckCircle2, Languages, Loader2, Sparkles, X } from 'lucide-react';
import { api, getFriendlyErrorMessage } from '../api/client';
import { useI18n } from '../i18n/I18nContext';
import type { LanguageCheckResponse, MascotState } from '../types/api';
import { AnimatedEllipsisText } from './AnimatedEllipsisText';
import { AudioPlayer } from './AudioPlayer';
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

// Obsidian GPU Vice-rimmed bidirectional Spanish checker with unclipped interactive Lucia and lazy on-demand TTS.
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
      const response = await api.checkLanguage({ text: trimmed, uiLang: isOwner ? 'pl' : lang });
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
      ? { label: t.guide.checkerStatusPerfect, cls: 'border-vice-violet/45 bg-vice-violet/15 text-vice-violet' }
      : result.status === 'corrected'
        ? { label: t.guide.checkerStatusCorrected, cls: 'border-vice-orange/45 bg-vice-orange/15 text-vice-orange' }
        : result.status === 'translated'
          ? { label: t.guide.checkerStatusTranslated, cls: 'border-vice-pink/45 bg-vice-pink/15 text-vice-pink' }
          : { label: t.guide.checkerStatusRejected, cls: 'border-white/15 bg-white/[0.06] text-zinc-300' }
    : null;

  return (
    <section className="relative">
      {/* Plain absolute wrapper owns inset-0 so unlayered .home-mockup-dark (position: relative) never collapses */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <div className="home-mockup-dark h-full w-full p-[1.5px]">
          <div className="home-dark-atmosphere h-full w-full rounded-[18.5px]" />
        </div>
      </div>

      <div
        data-surface="dark"
        className={`relative z-10 flex flex-col items-center gap-5 px-5 pt-14 pb-7 text-white sm:px-7 sm:py-7 lg:flex-row lg:gap-8 ${
          result ? 'lg:items-start' : 'lg:items-center'
        }`}
      >
        <div className="shrink-0">
          <MascotAvatar state={mascotState} audioLevel={audioLevel} compact dark interactive />
        </div>

        <div className="min-w-0 w-full flex-1 space-y-4">
          <div className="flex flex-col items-center gap-1 text-center lg:items-start lg:text-left">
            <div className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold tracking-[0.18em] uppercase text-zinc-400">
              <Languages className="h-3.5 w-3.5 text-vice-pink" aria-hidden="true" />
              <span>{t.guide.checkerEyebrow}</span>
              <InfoHint
                heading={t.tooltips.smartCheckHeading}
                content={t.tooltips.smartCheckBody}
                ariaLabel={t.a11y.moreInfoAria(t.tooltips.smartCheckHeading)}
                preferredSide="bottom"
              />
            </div>
            <h2 className="font-display text-lg font-bold tracking-tight text-balance text-white sm:text-xl">
              {t.guide.checkerTitle}
            </h2>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3">
            <div className="flex flex-col gap-2.5 sm:flex-row">
              <div className="relative flex-1">
                <input
                  type="text"
                  value={inputText}
                  maxLength={MAX_CHECK_LENGTH}
                  onChange={(event) => setInputText(event.target.value)}
                  placeholder={t.guide.checkerPlaceholder}
                  aria-label={t.guide.checkerTitle}
                  className="w-full rounded-xl border border-white/18 bg-white/[0.07] py-2.5 pr-16 pl-4 text-sm text-white placeholder:text-zinc-400 transition-colors focus:border-vice-pink/60 focus:bg-white/10 focus:outline-none"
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
                      className="pointer-events-auto rounded-full p-0.5 text-zinc-400 transition-colors hover:text-white"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}
                  <span className="font-mono text-[10px] tabular-nums text-zinc-400">
                    {inputText.length}/{MAX_CHECK_LENGTH}
                  </span>
                </div>
              </div>

              <button
                type="submit"
                disabled={checking || inputText.trim().length === 0 || (!isOwner && !sandboxAvailable)}
                className="studio-btn-primary inline-flex shrink-0 items-center justify-center gap-2 px-6 py-2.5 text-sm"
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

            <div className="flex flex-wrap items-center justify-center gap-1.5 lg:justify-start">
              <span className="w-full text-center font-mono text-[10px] tracking-[0.14em] uppercase text-zinc-400 sm:mr-1 sm:w-auto sm:text-left">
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
                  className="rounded-full border border-white/16 bg-white/6 px-3 py-1 text-[11px] font-medium text-zinc-200 transition-colors hover:border-vice-pink/60 hover:bg-white/10 hover:text-white"
                >
                  {sample}
                </button>
              ))}
            </div>
          </form>

          {result && statusMeta && (
            <div role="status" aria-live="polite" className="studio-enter space-y-4 border-t border-white/12 pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold tracking-wider uppercase ${statusMeta.cls}`}
                >
                  {result.status === 'perfect' && <CheckCircle2 className="h-3 w-3" aria-hidden="true" />}
                  <span>{statusMeta.label}</span>
                </span>
                {result.cached && (
                  <span className="font-mono text-[10px] tracking-wider uppercase text-zinc-400">
                    {t.guide.checkerCachedTag}
                  </span>
                )}
              </div>

              {result.status === 'rejected' ? (
                <p className="text-sm leading-relaxed font-medium text-zinc-200">{result.note}</p>
              ) : (
                <div className="space-y-4">
                  <div className="grid gap-4 sm:grid-cols-2 sm:gap-6">
                    <div className="border-l-2 border-vice-violet pl-4">
                      <div className="font-mono text-[9.5px] font-semibold tracking-[0.16em] uppercase text-zinc-400">
                        {t.guide.checkerSpanishLabel}
                      </div>
                      <p className="mt-1 font-display text-lg font-bold text-white sm:text-xl">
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

                    <div className="editorial-rail-dark space-y-2.5">
                      <div>
                        <div className="font-mono text-[9.5px] font-semibold tracking-[0.16em] uppercase text-zinc-400">
                          {t.guide.checkerTranslationLabel}
                        </div>
                        <p className="mt-1 text-sm font-semibold text-white sm:text-base">{result.translation}</p>
                      </div>
                      <div className="border-t border-white/10 pt-2">
                        <div className="font-mono text-[9.5px] font-semibold tracking-[0.16em] uppercase text-vice-pink">
                          {t.guide.checkerNoteLabel}
                        </div>
                        <p className="mt-0.5 text-xs leading-relaxed text-zinc-300">{result.note}</p>
                      </div>
                    </div>
                  </div>

                  {result.exampleEs && (
                    <div className="flex flex-col items-start justify-between gap-2.5 border-t border-white/10 pt-3 sm:flex-row sm:items-center">
                      <div className="min-w-0 space-y-0.5">
                        <div className="font-mono text-[9.5px] font-semibold tracking-[0.16em] uppercase text-zinc-400">
                          {t.guide.checkerExampleLabel}
                        </div>
                        <p className="text-xs font-semibold text-white sm:text-sm">{result.exampleEs}</p>
                        {result.exampleTranslation && (
                          <p className="inline-flex items-center gap-1 text-xs italic text-zinc-400">
                            <ArrowRight className="h-3 w-3 shrink-0 text-vice-pink" aria-hidden="true" />
                            <span>{result.exampleTranslation}</span>
                          </p>
                        )}
                      </div>
                      <div className="shrink-0">
                        <AudioPlayer
                          spanishText={result.exampleEs}
                          isOwner={isOwner}
                          hideSlow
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
