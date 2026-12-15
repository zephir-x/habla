import { useState } from 'react';
import { Gauge, Loader2, Play, Square } from 'lucide-react';
import { audioPlayback } from '../api/audioPlayback';
import { api, getFriendlyErrorMessage } from '../api/client';
import type { VoiceOption } from '../types/api';

interface AudioPlayerProps {
  audioBase64: string;
  spanishText: string;
  voice: VoiceOption;
  isOwner: boolean;
  onSpeakingChange?: (speaking: boolean) => void;
  onAudioLevelChange?: (level: number) => void;
  onError?: (message: string) => void;
}

// Client-side cache for Owner Azure SSML slow replays to avoid duplicate server calls.
const slowReplayCache = new Map<string, string>();

// Compact inline controls for normal and slow (0.8x) Spanish speech playback.
export function AudioPlayer({
  audioBase64,
  spanishText,
  voice,
  isOwner,
  onSpeakingChange,
  onAudioLevelChange,
  onError,
}: AudioPlayerProps) {
  const [activeMode, setActiveMode] = useState<'normal' | 'slow' | null>(null);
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

  const handleNormalClick = () => {
    void playClip(audioBase64, 'normal', 1.0);
  };

  const handleSlowClick = async () => {
    if (activeMode === 'slow') {
      audioPlayback.stop();
      setActiveMode(null);
      onSpeakingChange?.(false);
      onAudioLevelChange?.(0);
      return;
    }

    // In Sandbox mode, always use local HTML5 playbackRate = 0.8 to preserve burst and TTS quotas.
    if (!isOwner || spanishText.trim().length === 0 || spanishText.trim().length > 300) {
      await playClip(audioBase64, 'slow', 0.8);
      return;
    }

    const cacheKey = `${voice}:slow:${spanishText.trim()}`;
    const cached = slowReplayCache.get(cacheKey);
    if (cached) {
      await playClip(cached, 'slow', 1.0);
      return;
    }

    audioPlayback.unlock();
    setLoadingSlow(true);
    try {
      const response = await api.replayTts({
        text: spanishText.trim(),
        voice,
        slow: true,
      });
      slowReplayCache.set(cacheKey, response.audioBase64);
      await playClip(response.audioBase64, 'slow', 1.0);
    } catch (error) {
      // Fallback cleanly to local 0.8x playback if Azure replay fails.
      onError?.(getFriendlyErrorMessage(error));
      await playClip(audioBase64, 'slow', 0.8);
    } finally {
      setLoadingSlow(false);
    }
  };

  return (
    <div className="inline-flex flex-wrap items-center gap-1.5">
      <button
        type="button"
        onClick={handleNormalClick}
        className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
          activeMode === 'normal'
            ? 'border-[#18181B] bg-[#18181B] text-white'
            : 'border-[#E5E7EB] bg-white text-[#18181B] hover:border-[#D4D4D8] hover:bg-[#FAFAFA]'
        }`}
      >
        {activeMode === 'normal' ? <Square className="h-3 w-3 fill-current" /> : <Play className="h-3 w-3 fill-current" />}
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
