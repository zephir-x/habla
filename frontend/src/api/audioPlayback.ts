// Shared single-element audio playback manager with mobile Safari autoplay unlock and live AnalyserNode metering.

interface PlaybackCallbacks {
  playbackRate?: number;
  onStart?: () => void;
  onLevel?: (level: number) => void;
  onEnd?: () => void;
  onAutoplayBlocked?: () => void;
}

// Tiny valid silent WAV clip used synchronously inside user gestures to unlock mobile autoplay policies.
const SILENT_UNLOCK_DATA_URI =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

class AudioPlaybackManager {
  private audio: HTMLAudioElement | null = null;
  private audioContext: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private sourceConnected = false;
  private currentBlobUrl: string | null = null;
  private rafId: number | null = null;
  private activeCallbacks: PlaybackCallbacks | null = null;
  private unlocked = false;

  private ensureAudioElement(): HTMLAudioElement {
    if (!this.audio) {
      this.audio = new Audio();
      this.audio.preload = 'auto';
      this.audio.setAttribute('playsinline', 'true');
    }
    return this.audio;
  }

  private ensureAnalyser(audio: HTMLAudioElement): void {
    if (this.sourceConnected) {
      return;
    }

    const AudioContextCtor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextCtor) {
      return;
    }

    try {
      this.audioContext = new AudioContextCtor();
      const source = this.audioContext.createMediaElementSource(audio);
      this.analyser = this.audioContext.createAnalyser();
      this.analyser.fftSize = 256;
      source.connect(this.analyser);
      this.analyser.connect(this.audioContext.destination);
      this.sourceConnected = true;
    } catch {
      // Fallback gracefully to plain HTMLAudioElement playback without volume metering.
      this.analyser = null;
    }
  }

  public unlock(): void {
    const audio = this.ensureAudioElement();
    this.ensureAnalyser(audio);

    if (this.audioContext && this.audioContext.state === 'suspended') {
      void this.audioContext.resume();
    }

    if (this.unlocked) {
      return;
    }

    try {
      audio.muted = true;
      audio.src = SILENT_UNLOCK_DATA_URI;
      const playPromise = audio.play();
      if (playPromise) {
        playPromise
          .then(() => {
            if (!this.activeCallbacks && audio.src === SILENT_UNLOCK_DATA_URI) {
              audio.pause();
              audio.currentTime = 0;
              audio.muted = false;
            }
            this.unlocked = true;
          })
          .catch(() => {
            if (!this.activeCallbacks) {
              audio.muted = false;
            }
          });
      } else {
        audio.muted = false;
        this.unlocked = true;
      }
    } catch {
      audio.muted = false;
    }
  }

  public stop(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }

    if (this.audio) {
      this.audio.onended = null;
      this.audio.onerror = null;
      this.audio.pause();
      this.audio.currentTime = 0;
    }

    if (this.currentBlobUrl) {
      URL.revokeObjectURL(this.currentBlobUrl);
      this.currentBlobUrl = null;
    }

    const previous = this.activeCallbacks;
    this.activeCallbacks = null;
    previous?.onLevel?.(0);
    previous?.onEnd?.();
  }

  public async playBase64Mp3(base64: string, callbacks: PlaybackCallbacks = {}): Promise<boolean> {
    this.stop();

    const audio = this.ensureAudioElement();
    this.ensureAnalyser(audio);

    if (this.audioContext && this.audioContext.state === 'suspended') {
      try {
        await this.audioContext.resume();
      } catch {
        // Ignore resume failure and attempt audio.play() directly.
      }
    }

    const blobUrl = base64ToBlobUrl(base64, 'audio/mpeg');
    this.currentBlobUrl = blobUrl;
    this.activeCallbacks = callbacks;

    audio.muted = false;
    audio.src = blobUrl;
    audio.playbackRate = callbacks.playbackRate ?? 1.0;

    const handleFinish = () => {
      if (this.activeCallbacks !== callbacks) {
        return;
      }
      this.stop();
    };

    audio.onended = handleFinish;
    audio.onerror = handleFinish;

    try {
      await audio.play();
      if (this.activeCallbacks !== callbacks) {
        return false;
      }
      callbacks.onStart?.();
      this.startLevelLoop(callbacks);
      return true;
    } catch (error) {
      // Ignore play() interruptions triggered by stop(), rapid replay, or React StrictMode double-mount cleanup.
      const wasAborted =
        this.activeCallbacks !== callbacks || (error instanceof DOMException && error.name === 'AbortError');
      if (wasAborted) {
        return false;
      }
      this.stop();
      callbacks.onAutoplayBlocked?.();
      return false;
    }
  }

  private startLevelLoop(callbacks: PlaybackCallbacks): void {
    if (!this.analyser || !callbacks.onLevel) {
      return;
    }

    const analyser = this.analyser;
    const buffer = new Uint8Array(analyser.frequencyBinCount);

    const tick = () => {
      if (this.activeCallbacks !== callbacks || !this.audio || this.audio.paused) {
        return;
      }

      analyser.getByteTimeDomainData(buffer);
      let sumSquares = 0;
      for (let i = 0; i < buffer.length; i++) {
        const centered = (buffer[i] - 128) / 128;
        sumSquares += centered * centered;
      }
      const rms = Math.sqrt(sumSquares / buffer.length);
      const normalized = Math.min(1, rms * 3.4);
      callbacks.onLevel?.(normalized);

      this.rafId = requestAnimationFrame(tick);
    };

    this.rafId = requestAnimationFrame(tick);
  }
}

function base64ToBlobUrl(base64: string, mimeType: string): string {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return URL.createObjectURL(new Blob([bytes], { type: mimeType }));
}

export const audioPlayback = new AudioPlaybackManager();
