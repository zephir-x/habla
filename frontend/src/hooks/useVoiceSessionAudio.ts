import { useCallback, useEffect, useState } from 'react';
import { audioPlayback } from '../api/audioPlayback';
import { soundEngine } from '../api/soundEngine';

interface UseVoiceSessionAudioOptions {
  isActive: boolean;
  isRecording: boolean;
  onAutoplayBlocked: () => void;
}

// Manages shared TTS playback state, audio-level metering, ambient ducking, and tab-switch cleanup for voice modes.
export function useVoiceSessionAudio({
  isActive,
  isRecording,
  onAutoplayBlocked,
}: UseVoiceSessionAudioOptions) {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [audioLevel, setAudioLevel] = useState(0);

  useEffect(() => {
    if (!isActive) {
      audioPlayback.stop();
      setIsSpeaking(false);
      setAudioLevel(0);
      soundEngine.setVoiceActivity('idle');
    }
  }, [isActive]);

  useEffect(() => {
    if (!isActive) {
      return;
    }
    soundEngine.setVoiceActivity(isRecording ? 'recording' : isSpeaking ? 'speaking' : 'idle');
  }, [isActive, isRecording, isSpeaking]);

  useEffect(() => {
    return () => {
      audioPlayback.stop();
      soundEngine.setVoiceActivity('idle');
    };
  }, []);

  const playAutoReply = useCallback(
    (base64: string) => {
      void audioPlayback.playBase64Mp3(base64, {
        playbackRate: 1.0,
        onStart: () => setIsSpeaking(true),
        onLevel: (level) => setAudioLevel(level),
        onEnd: () => {
          setIsSpeaking(false);
          setAudioLevel(0);
        },
        onAutoplayBlocked: () => {
          setIsSpeaking(false);
          onAutoplayBlocked();
        },
      });
    },
    [onAutoplayBlocked],
  );

  return {
    isSpeaking,
    setIsSpeaking,
    audioLevel,
    setAudioLevel,
    playAutoReply,
  };
}
