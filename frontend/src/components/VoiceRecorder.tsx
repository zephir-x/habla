import { useCallback, useEffect, useRef, useState } from 'react';
import { Mic, Square, Timer } from 'lucide-react';
import { audioPlayback } from '../api/audioPlayback';
import { useHasFinePointer } from '../hooks/useHasFinePointer';
import type { ResponseNudgeControl } from '../hooks/useResponseNudge';
import { useI18n } from '../i18n/I18nContext';
import { StudioTooltip } from './StudioTooltip';

interface VoiceRecorderProps {
  disabled?: boolean;
  isActive?: boolean;
  isModalOpen?: boolean;
  dark?: boolean;
  nudge?: ResponseNudgeControl;
  onRecordingChange?: (isRecording: boolean) => void;
  onAudioLevelChange?: (level: number) => void;
  onAudioReady: (blob: Blob, mimeType: string) => void;
  onNotice?: (message: string) => void;
  onError?: (message: string) => void;
}

const MAX_RECORDING_SECONDS = 40;
const MIN_RECORDING_MS = 350;
const MIN_SPEECH_PEAK_LEVEL = 0.03;
const SPEECH_AUDIO_BITRATE_BPS = 24000;
const METER_BARS = [0.45, 0.72, 0.92, 1, 0.85, 0.95, 1, 0.88, 0.96, 0.8, 0.65, 0.45];

function negotiateAudioMimeType(): string {
  if (typeof MediaRecorder === 'undefined') {
    return '';
  }

  const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'];
  for (const candidate of candidates) {
    if (MediaRecorder.isTypeSupported(candidate)) {
      return candidate;
    }
  }

  return '';
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }

  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

// Cross-device voice recorder with liquid droplet trigger, Spacebar PTT, mobile tap mode, 40s cap, and stream teardown.
export function VoiceRecorder({
  disabled = false,
  isActive = true,
  isModalOpen = false,
  dark = false,
  nudge,
  onRecordingChange,
  onAudioLevelChange,
  onAudioReady,
  onNotice,
  onError,
}: VoiceRecorderProps) {
  const [isRecording, setIsRecording] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [micLevel, setMicLevel] = useState(0);
  const hasFinePointer = useHasFinePointer();
  const { t } = useI18n();

  const isRecordingRef = useRef(false);
  const startedBySpaceRef = useRef(false);
  const startTimestampRef = useRef(0);
  const peakMicLevelRef = useRef(0);
  const analyserReadyRef = useRef(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const mimeTypeRef = useRef<string>('audio/webm');
  const rafRef = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);
  const stopLockRef = useRef(false);

  const cleanupResources = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }

    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }

    // Immediately stop all microphone tracks so mobile OSes release earpiece audio routing.
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }

    if (audioContextRef.current) {
      void audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }

    setMicLevel(0);
    onAudioLevelChange?.(0);
  }, [onAudioLevelChange]);

  const stopRecording = useCallback(() => {
    if (!isRecordingRef.current || stopLockRef.current) {
      return;
    }
    stopLockRef.current = true;
    audioPlayback.unlock();

    const recorder = mediaRecorderRef.current;
    isRecordingRef.current = false;
    setIsRecording(false);
    onRecordingChange?.(false);

    if (recorder && recorder.state !== 'inactive') {
      try {
        recorder.stop();
      } catch {
        cleanupResources();
        stopLockRef.current = false;
      }
    } else {
      cleanupResources();
      stopLockRef.current = false;
    }
  }, [cleanupResources, onRecordingChange]);

  const startRecording = useCallback(async () => {
    if (disabled || isRecordingRef.current) {
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      onError?.(t.recorder.unsupportedBrowser);
      return;
    }

    audioPlayback.stop();
    audioPlayback.unlock();

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      const negotiatedMime = negotiateAudioMimeType();
      let recorder: MediaRecorder;
      try {
        recorder = negotiatedMime
          ? new MediaRecorder(stream, { mimeType: negotiatedMime, audioBitsPerSecond: SPEECH_AUDIO_BITRATE_BPS })
          : new MediaRecorder(stream, { audioBitsPerSecond: SPEECH_AUDIO_BITRATE_BPS });
      } catch {
        recorder = negotiatedMime ? new MediaRecorder(stream, { mimeType: negotiatedMime }) : new MediaRecorder(stream);
      }

      mediaStreamRef.current = stream;
      mediaRecorderRef.current = recorder;
      chunksRef.current = [];
      mimeTypeRef.current = recorder.mimeType || negotiatedMime || 'audio/webm';
      startTimestampRef.current = Date.now();
      peakMicLevelRef.current = 0;
      analyserReadyRef.current = false;
      stopLockRef.current = false;

      recorder.ondataavailable = (event: BlobEvent) => {
        if (event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        const elapsedMs = Date.now() - startTimestampRef.current;
        const detectedMime = mimeTypeRef.current;
        const recordedChunks = chunksRef.current;
        const measuredPeak = peakMicLevelRef.current;
        const analyserWasActive = analyserReadyRef.current;
        chunksRef.current = [];
        mediaRecorderRef.current = null;

        cleanupResources();
        stopLockRef.current = false;

        const reportRetryNotice = (msg: string) => {
          if (onNotice) {
            onNotice(msg);
          } else {
            onError?.(msg);
          }
        };

        if (elapsedMs < MIN_RECORDING_MS || recordedChunks.length === 0) {
          reportRetryNotice(t.recorder.tooShort);
          return;
        }

        const blob = new Blob(recordedChunks, { type: detectedMime });
        if (blob.size === 0) {
          reportRetryNotice(t.recorder.noAudioCaptured);
          return;
        }

        if (analyserWasActive && measuredPeak < MIN_SPEECH_PEAK_LEVEL) {
          reportRetryNotice(t.recorder.noVoiceDetected);
          return;
        }

        onAudioReady(blob, detectedMime);
      };

      // Wire Web Audio AnalyserNode for real-time microphone input feedback.
      const AudioContextCtor =
        window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioContextCtor) {
        try {
          const ctx = new AudioContextCtor();
          const source = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 256;
          source.connect(analyser);
          audioContextRef.current = ctx;

          const data = new Uint8Array(analyser.frequencyBinCount);
          analyserReadyRef.current = true;
          const sampleLevel = () => {
            if (!isRecordingRef.current) {
              return;
            }
            analyser.getByteTimeDomainData(data);
            let sumSq = 0;
            for (let i = 0; i < data.length; i++) {
              const normalized = (data[i] - 128) / 128;
              sumSq += normalized * normalized;
            }
            const rms = Math.sqrt(sumSq / data.length);
            const level = Math.min(1, rms * 3.8);
            if (level > peakMicLevelRef.current) {
              peakMicLevelRef.current = level;
            }
            setMicLevel(level);
            onAudioLevelChange?.(level);
            rafRef.current = requestAnimationFrame(sampleLevel);
          };
          rafRef.current = requestAnimationFrame(sampleLevel);
        } catch {
          // Proceed with recording even if level visualization cannot initialize.
        }
      }

      isRecordingRef.current = true;
      setIsRecording(true);
      setElapsedSeconds(0);
      onRecordingChange?.(true);
      recorder.start();

      timerRef.current = window.setInterval(() => {
        const seconds = (Date.now() - startTimestampRef.current) / 1000;
        if (seconds >= MAX_RECORDING_SECONDS) {
          setElapsedSeconds(MAX_RECORDING_SECONDS);
          stopRecording();
        } else {
          setElapsedSeconds(seconds);
        }
      }, 100);
    } catch (error) {
      cleanupResources();
      if (error instanceof DOMException && error.name === 'NotAllowedError') {
        onError?.(t.recorder.micDenied);
      } else if (error instanceof DOMException && error.name === 'NotFoundError') {
        onError?.(t.recorder.micNotFound);
      } else {
        onError?.(t.recorder.micStartFailed);
      }
    }
  }, [cleanupResources, disabled, onAudioLevelChange, onAudioReady, onError, onNotice, onRecordingChange, stopRecording, t.recorder]);

  const cancelRecording = useCallback(() => {
    if (!isRecordingRef.current && !mediaRecorderRef.current && !mediaStreamRef.current) {
      return;
    }

    startedBySpaceRef.current = false;
    isRecordingRef.current = false;
    stopLockRef.current = false;
    chunksRef.current = [];
    setIsRecording(false);
    onRecordingChange?.(false);

    const recorder = mediaRecorderRef.current;
    mediaRecorderRef.current = null;
    if (recorder) {
      recorder.onstop = null;
      if (recorder.state !== 'inactive') {
        try {
          recorder.stop();
        } catch {
          // Ignore stop error while cancelling hidden tab recording.
        }
      }
    }

    cleanupResources();
  }, [cleanupResources, onRecordingChange]);

  // Safely abort active microphone recording when parent tab becomes hidden.
  useEffect(() => {
    if (!isActive) {
      cancelRecording();
    }
  }, [cancelRecording, isActive]);

  // Desktop Spacebar push-to-talk listener (disabled inside hidden tabs, inputs, or open modals).
  useEffect(() => {
    if (!isActive) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.code !== 'Space' || event.repeat || disabled || isModalOpen) {
        return;
      }
      if (isEditableElement(event.target) || isEditableElement(document.activeElement)) {
        return;
      }

      event.preventDefault();
      if (!isRecordingRef.current) {
        startedBySpaceRef.current = true;
        void startRecording();
      }
    };

    const handleKeyUp = (event: KeyboardEvent) => {
      if (event.code !== 'Space' || !startedBySpaceRef.current) {
        return;
      }
      startedBySpaceRef.current = false;
      event.preventDefault();
      if (isRecordingRef.current) {
        stopRecording();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [disabled, isActive, isModalOpen, startRecording, stopRecording]);

  // Always release microphone tracks on component unmount.
  useEffect(() => {
    return () => {
      isRecordingRef.current = false;
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // Ignore stop failure during teardown.
        }
      }
      cleanupResources();
    };
  }, [cleanupResources]);

  const handleToggleClick = () => {
    if (disabled) {
      return;
    }
    startedBySpaceRef.current = false;
    if (isRecording) {
      stopRecording();
    } else {
      void startRecording();
    }
  };

  const progressPercent = Math.min(100, (elapsedSeconds / MAX_RECORDING_SECONDS) * 100);
  const remainingSeconds = Math.max(0, Math.ceil(MAX_RECORDING_SECONDS - elapsedSeconds));

  return (
    <div className="flex w-full flex-col items-center gap-2.5 sm:flex-row sm:justify-between sm:gap-4">
      <div className="relative flex w-full shrink-0 items-center justify-center sm:w-auto">
        {isRecording && (
          <>
            <span className="droplet-ripple" aria-hidden="true" />
            <span className="droplet-ripple droplet-ripple-delayed" aria-hidden="true" />
          </>
        )}

        <button
          type="button"
          onClick={handleToggleClick}
          onContextMenu={(event) => event.preventDefault()}
          disabled={disabled}
          aria-pressed={isRecording}
          className={`studio-btn-primary relative z-10 inline-flex w-full items-center justify-center gap-2.5 px-6 py-3 text-sm select-none touch-manipulation sm:w-auto ${
            isRecording ? 'vice-gradient-flow shadow-md' : ''
          }`}
        >
          {isRecording ? (
            <Square className="h-4 w-4 fill-current" aria-hidden="true" />
          ) : (
            <Mic className="h-4 w-4" aria-hidden="true" />
          )}
          <span>{isRecording ? t.recorder.stopAndSend : t.recorder.start}</span>
        </button>
      </div>

      {/* Screen-reader live region announcing microphone capture transitions */}
      <span className="sr-only" role="status" aria-live="polite">
        {isRecording ? t.a11y.recordingStartedLive : ''}
      </span>

      {/* Live acoustic meter and 40s cap or tempo control + device-tailored hint */}
      {isRecording ? (
        <div className="flex w-full flex-1 flex-col gap-1.5 sm:max-w-md">
          <div className="flex items-center justify-between gap-3">
            <div className="flex h-6 items-center gap-1" aria-hidden="true">
              {METER_BARS.map((weight, index) => {
                const barHeight = Math.max(4, Math.round(4 + micLevel * weight * 20));
                return (
                  <span
                    key={index}
                    className="w-1 rounded-full vice-gradient-bg transition-all duration-75"
                    style={{ height: `${barHeight}px`, opacity: 0.4 + micLevel * 0.6 }}
                  />
                );
              })}
            </div>

            <span
              className={`font-mono text-[11px] font-medium uppercase tracking-wider tabular-nums ${
                dark ? 'text-zinc-200' : 'text-ink-strong'
              }`}
            >
              {remainingSeconds}S / {MAX_RECORDING_SECONDS}S
            </span>
          </div>

          <div
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={MAX_RECORDING_SECONDS}
            aria-valuenow={Math.round(elapsedSeconds)}
            className={`h-1.5 w-full overflow-hidden rounded-full ${dark ? 'bg-white/12' : 'bg-hairline'}`}
          >
            <div
              className="h-full vice-gradient-flow transition-all duration-100"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-end sm:gap-3.5">
          {nudge && (
            <StudioTooltip
              heading={t.tooltips.nudgeHeading}
              content={t.tooltips.nudgeBody}
              preferredSide="top"
            >
              <button
                type="button"
                onClick={nudge.onToggle}
                aria-label={nudge.enabled ? t.nudge.titleOn : t.nudge.titleOff}
                aria-pressed={nudge.enabled}
                className={`relative inline-flex items-center gap-1.5 overflow-hidden rounded-full border px-3 py-1.5 font-mono text-[10px] font-semibold tracking-[0.12em] uppercase transition-all duration-200 ${
                  nudge.enabled
                    ? nudge.isWaiting
                      ? dark
                        ? 'border-vice-pink/55 bg-vice-pink/15 text-white'
                        : 'border-vice-pink/50 bg-vice-pink/[0.07] text-ink'
                      : dark
                        ? 'border-white/16 bg-white/6 text-zinc-200 hover:border-white/30'
                        : 'border-hairline bg-canvas text-ink-strong hover:border-hairline-strong'
                    : dark
                      ? 'border-white/12 bg-transparent text-zinc-500 hover:text-zinc-300'
                      : 'border-hairline bg-white text-ink-icon hover:text-ink-muted'
                }`}
              >
                <Timer
                  aria-hidden="true"
                  className={`h-3 w-3 shrink-0 transition-colors ${
                    !nudge.enabled
                      ? 'text-ink-icon'
                      : nudge.isWaiting || nudge.secondsLeft <= 3
                        ? 'text-vice-orange'
                        : 'text-vice-pink'
                  }`}
                />
                <span className="tabular-nums">
                  {nudge.enabled
                    ? nudge.armed
                      ? `${t.nudge.toggleLabel} · ${nudge.secondsLeft}S`
                      : `${t.nudge.toggleLabel} ${nudge.totalSeconds}S`
                    : t.nudge.offLabel}
                </span>

                {nudge.enabled && nudge.armed && !nudge.isWaiting && (
                  <span
                    className={`pointer-events-none absolute right-0 bottom-0 left-0 h-0.5 overflow-hidden ${
                      dark ? 'bg-white/12' : 'bg-hairline'
                    }`}
                    aria-hidden="true"
                  >
                    <span
                      key={nudge.cycleId}
                      className="animate-toast-timer block h-full w-full vice-gradient-bg"
                      style={{ animationDuration: `${nudge.totalSeconds}s` }}
                    />
                  </span>
                )}
              </button>
            </StudioTooltip>
          )}

          <p
            className={`text-center font-mono text-[10px] uppercase tracking-[0.11em] sm:text-right sm:text-[11px] sm:tracking-[0.12em] ${
              dark ? 'text-zinc-400' : 'text-ink-subtle'
            }`}
          >
            {hasFinePointer
              ? t.recorder.hintDesktop(MAX_RECORDING_SECONDS)
              : t.recorder.hintTouch(MAX_RECORDING_SECONDS)}
          </p>
        </div>
      )}
    </div>
  );
}
