import { useState } from 'react';
import { Gauge, Loader2, Play, Square } from 'lucide-react';
import { audioPlayback } from '../api/audioPlayback';
import { api, getFriendlyErrorMessage } from '../api/client';

interface AudioPlayerProps {
  audioBase64?: string;
  spanishText: string;
  isOwner: boolean;
  onAudioLoaded?: (audioBase64: string) => void;
  onSpeakingChange?: (speaking: boolean) => void;
  onAudioLevelChange?: (level: number) => void;
  onError?: (message: string) => void;
}

// Client-side caches avoiding duplicate Azure TTS requests across normal lazy replays and Owner slow replays.
const normalReplayCache = new Map<string, string>();
const slowReplayCache = new Map<string, string>();

// Compact inline controls for normal and slow (0.8x) Spanish playback with lazy TTS hydration after reload.
export function AudioPlayer({
  audioBase64,
  spanishText,
  isOwner,
  onAudioLoaded,
  onSpeakingChange,
  onAudioLevelChange,
  onError,
}: AudioPlayerProps) {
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
        onError?.('Przeglądarka zablokowała automatyczne odtwarzanie. Kliknij „Odtwórz”.');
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
      onError?.(getFriendlyErrorMessage(error));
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
        onError?.(getFriendlyErrorMessage(error));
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
      onError?.(getFriendlyErrorMessage(error));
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
    <div className="inline-flex flex-wrap items-center gap-1.5">
      <button
        type="button"
        onClick={() => void handleNormalClick()}
        disabled={loadingNormal}
        className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors disabled:opacity-50 ${
          activeMode === 'normal'
            ? 'border-[#18181B] bg-[#18181B] text-white'
            : 'border-[#E5E7EB] bg-white text-[#18181B] hover:border-[#D4D4D8] hover:bg-[#FAFAFA]'
        }`}
      >
        {loadingNormal ? (
          <Loader2 className="h-3 w-3 animate-spin" />
        ) : activeMode === 'normal' ? (
          <Square className="h-3 w-3 fill-current" />
        ) : (
          <Play className="h-3 w-3 fill-current" />
        )}
        <span>{activeMode === 'normal' ? 'Zatrzymaj' : 'Odtwórz'}</span>
      </button>

      <button
        type="button"
        onClick={() => void handleSlowClick()}
        disabled={loadingSlow}
        className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors disabled:opacity-50 ${
          activeMode === 'slow'
            ? 'border-[#18181B] bg-[#18181B] text-white'
            : 'border-[#E5E7EB] bg-white text-[#52525B] hover:border-[#D4D4D8] hover:bg-[#FAFAFA] hover:text-[#09090B]'
        }`}
      >
        {loadingSlow ? (
          <Loader2 className="h-3 w-3 animate-spin" />
        ) : activeMode === 'slow' ? (
          <Square className="h-3 w-3 fill-current" />
        ) : (
          <Gauge className="h-3.5 w-3.5" />
        )}
        <span>Wolniej (0.8x)</span>
      </button>
    </div>
  );
}
