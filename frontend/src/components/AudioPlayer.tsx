import { useState } from 'react';
import { Gauge, Loader2, Play, Square } from 'lucide-react';
import { audioPlayback } from '../api/audioPlayback';
import { api, getFriendlyErrorMessage } from '../api/client';
import { useI18n } from '../i18n/I18nContext';
import { StudioTooltip } from './StudioTooltip';

interface AudioPlayerProps {
  audioBase64?: string;
  spanishText: string;
  isOwner: boolean;
  hideSlow?: boolean;
  iconOnly?: boolean;
  onAudioLoaded?: (audioBase64: string) => void;
  onSpeakingChange?: (speaking: boolean) => void;
  onAudioLevelChange?: (level: number) => void;
  onError?: (message: string) => void;
}

// Client-side caches avoiding duplicate Azure TTS requests across normal lazy replays and Owner slow replays.
const normalReplayCache = new Map<string, string>();
const slowReplayCache = new Map<string, string>();

// Compact studio controls for normal and slow (0.8x) Spanish playback with lazy TTS hydration after reload.
export function AudioPlayer({
  audioBase64,
  spanishText,
  isOwner,
  hideSlow = false,
  iconOnly = false,
  onAudioLoaded,
  onSpeakingChange,
  onAudioLevelChange,
  onError,
}: AudioPlayerProps) {
  const { lang, t } = useI18n();
  const [activeMode, setActiveMode] = useState<'normal' | 'slow' | null>(null);
  const [loadingNormal, setLoadingNormal] = useState(false);
  const [loadingSlow, setLoadingSlow] = useState(false);

  const playClip = async (base64: string, mode: 'normal' | 'slow', playbackRate: number) => {
    audioPlayback.unlock();

    if (activeMode === mode) {
      audioPlayback.stop();
      setActiveMode(null);
      onSpeakingChange?.(false);
      onAudioLevelChange?.(0);
      return;
    }

    await audioPlayback.playBase64Mp3(base64, {
      playbackRate,
      onStart: () => {
        setActiveMode(mode);
        onSpeakingChange?.(true);
      },
      onLevel: (level) => {
        onAudioLevelChange?.(level);
      },
      onEnd: () => {
        setActiveMode(null);
        onSpeakingChange?.(false);
        onAudioLevelChange?.(0);
      },
      onAutoplayBlocked: () => {
        setActiveMode(null);
        onSpeakingChange?.(false);
        onError?.(t.audio.autoplayBlocked);
      },
    });
  };

  const resolveNormalAudio = async (): Promise<string | null> => {
    if (audioBase64) {
      return audioBase64;
    }

    const trimmed = spanishText.trim();
    if (trimmed.length === 0 || trimmed.length > 300) {
      return null;
    }

    const cached = normalReplayCache.get(trimmed);
    if (cached) {
      onAudioLoaded?.(cached);
      return cached;
    }

    const response = await api.replayTts({ text: trimmed, slow: false });
    normalReplayCache.set(trimmed, response.audioBase64);
    onAudioLoaded?.(response.audioBase64);
    return response.audioBase64;
  };

  const handleNormalClick = async () => {
    if (activeMode === 'normal') {
      audioPlayback.stop();
      setActiveMode(null);
      onSpeakingChange?.(false);
      onAudioLevelChange?.(0);
      return;
    }

    if (audioBase64) {
      await playClip(audioBase64, 'normal', 1.0);
      return;
    }

    audioPlayback.unlock();
    setLoadingNormal(true);
    try {
      const fetched = await resolveNormalAudio();
      if (fetched) {
        await playClip(fetched, 'normal', 1.0);
      }
    } catch (error) {
      onError?.(getFriendlyErrorMessage(error, lang));
    } finally {
      setLoadingNormal(false);
    }
  };

  const handleSlowClick = async () => {
    if (activeMode === 'slow') {
      audioPlayback.stop();
      setActiveMode(null);
      onSpeakingChange?.(false);
      onAudioLevelChange?.(0);
      return;
    }

    const trimmed = spanishText.trim();

    // In Sandbox mode, always use local HTML5 playbackRate = 0.8 (hydrating normal audio lazily only if restored).
    if (!isOwner || trimmed.length === 0 || trimmed.length > 300) {
      if (audioBase64) {
        await playClip(audioBase64, 'slow', 0.8);
        return;
      }

      audioPlayback.unlock();
      setLoadingSlow(true);
      try {
        const fetched = await resolveNormalAudio();
        if (fetched) {
          await playClip(fetched, 'slow', 0.8);
        }
      } catch (error) {
        onError?.(getFriendlyErrorMessage(error, lang));
      } finally {
        setLoadingSlow(false);
      }
      return;
    }

    const cached = slowReplayCache.get(trimmed);
    if (cached) {
      await playClip(cached, 'slow', 1.0);
      return;
    }

    audioPlayback.unlock();
    setLoadingSlow(true);
    try {
      const response = await api.replayTts({ text: trimmed, slow: true });
      slowReplayCache.set(trimmed, response.audioBase64);
      await playClip(response.audioBase64, 'slow', 1.0);
    } catch (error) {
      onError?.(getFriendlyErrorMessage(error, lang));
      if (audioBase64) {
        await playClip(audioBase64, 'slow', 0.8);
      }
    } finally {
      setLoadingSlow(false);
    }
  };

  const canPlay = Boolean(audioBase64) || (spanishText.trim().length > 0 && spanishText.trim().length <= 300);
  if (!canPlay) {
    return null;
  }

  return (
    <div className="inline-flex flex-wrap items-center gap-1 sm:gap-1.5">
      <StudioTooltip content={t.tooltips.audioPlayBody}>
        <button
          type="button"
          onClick={() => void handleNormalClick()}
          disabled={loadingNormal}
          aria-label={activeMode === 'normal' ? t.a11y.stopAudioAria : t.a11y.playSpanishAria}
          aria-pressed={activeMode === 'normal'}
          className={`inline-flex shrink-0 items-center justify-center whitespace-nowrap ${
            iconOnly ? 'h-8 w-8 rounded-full! p-0' : 'gap-1 px-2 py-1.5 text-[11px] sm:gap-1.5 sm:px-3 sm:text-xs'
          } ${activeMode === 'normal' ? 'studio-btn-primary' : 'studio-btn-secondary text-ink'}`}
        >
          {loadingNormal ? (
            <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
          ) : activeMode === 'normal' ? (
            <Square className="h-3 w-3 fill-current" aria-hidden="true" />
          ) : (
            <Play className={`h-3 w-3 fill-current ${iconOnly ? 'translate-x-[0.5px]' : ''}`} aria-hidden="true" />
          )}
          {!iconOnly &&
            (activeMode === 'normal' ? (
              <>
                <span className="sm:hidden">Stop</span>
                <span className="hidden sm:inline">{t.audio.stop}</span>
              </>
            ) : (
              <span>{t.audio.play}</span>
            ))}
        </button>
      </StudioTooltip>

      {!hideSlow && (
        <StudioTooltip content={t.tooltips.audioSlowBody}>
          <button
            type="button"
            onClick={() => void handleSlowClick()}
            disabled={loadingSlow}
            aria-label={activeMode === 'slow' ? t.a11y.stopAudioAria : t.a11y.slowSpanishAria}
            aria-pressed={activeMode === 'slow'}
            className={`inline-flex shrink-0 items-center gap-1 px-2 py-1.5 text-[11px] whitespace-nowrap sm:gap-1.5 sm:px-3 sm:text-xs ${
              activeMode === 'slow' ? 'studio-btn-primary' : 'studio-btn-secondary'
            }`}
          >
            {loadingSlow ? (
              <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
            ) : activeMode === 'slow' ? (
              <Square className="h-3 w-3 fill-current" aria-hidden="true" />
            ) : (
              <Gauge className="h-3 w-3 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
            )}
            <span className="hidden sm:inline">{t.audio.slower}</span>
            <span className="sm:hidden">0.8x</span>
          </button>
        </StudioTooltip>
      )}
    </div>
  );
}
