// Priority-file + generative Web Audio soundscape engine with smooth crossfade looping, voice-first ducking, and localStorage persistence.

export type SoundEffectName =
  | 'goal'
  | 'drill-perfect'
  | 'drill-almost'
  | 'drill-incorrect'
  | 'finish-happy'
  | 'finish-neutral';

export type VoiceActivityState = 'idle' | 'recording' | 'speaking';

export interface SoundPreferences {
  muted: boolean;
}

const STORAGE_KEY = 'habla_sound_prefs_v1';
const GENERATIVE_AMBIENT_GAIN = 0.22;
const CUSTOM_AMBIENT_GAIN = 0.115;
const SFX_BASE_GAIN = 0.42;

// Warm Spanish-inspired maj9 / add9 chord voicings (Hz) for the fallback generative ambient pad.
const AMBIENT_CHORDS: readonly (readonly number[])[] = [
  [196.0, 246.94, 293.66, 329.63, 392.0], // Gmaj9 / Em9 warmth
  [164.81, 220.0, 246.94, 329.63, 392.0], // Em9
  [174.61, 220.0, 261.63, 329.63, 392.0], // Fmaj9
  [196.0, 246.94, 293.66, 329.63, 440.0], // G6/9
];

function loadPreferences(): SoundPreferences {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return { muted: false };
    }
    const parsed = JSON.parse(raw) as Partial<SoundPreferences>;
    return { muted: Boolean(parsed.muted) };
  } catch {
    return { muted: false };
  }
}

function savePreferences(prefs: SoundPreferences): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage write errors cleanly.
  }
}

class AdaptiveSoundEngine {
  private prefs: SoundPreferences = loadPreferences();
  private listeners = new Set<(prefs: SoundPreferences) => void>();
  private ctx: AudioContext | null = null;
  private ambientGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private voiceActivity: VoiceActivityState = 'idle';

  private bufferCache = new Map<string, AudioBuffer | 'missing'>();
  private loadingPromises = new Map<string, Promise<AudioBuffer | 'missing'>>();

  private ambientActive = false;
  private usingCustomAmbient = false;
  private activeAmbientSources = new Set<AudioBufferSourceNode>();
  private customLoopTimerId: number | null = null;
  private generativeIntervalId: number | null = null;
  private generativeChordIndex = 0;

  getPreferences(): SoundPreferences {
    return { ...this.prefs };
  }

  subscribe(listener: (prefs: SoundPreferences) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(): void {
    const snapshot = this.getPreferences();
    this.listeners.forEach((listener) => listener(snapshot));
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') {
      return null;
    }

    if (!this.ctx) {
      const AudioContextCtor =
        window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioContextCtor) {
        return null;
      }

      const ctx = new AudioContextCtor();
      const ambientGain = ctx.createGain();
      ambientGain.gain.value = 0;
      ambientGain.connect(ctx.destination);

      const sfxGain = ctx.createGain();
      sfxGain.gain.value = this.prefs.muted ? 0 : SFX_BASE_GAIN;
      sfxGain.connect(ctx.destination);

      this.ctx = ctx;
      this.ambientGain = ambientGain;
      this.sfxGain = sfxGain;
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }

    return this.ctx;
  }

  // Called once on first user gesture so cozy ambient begins gently without browser autoplay warnings.
  unlockFromGesture(): void {
    if (this.prefs.muted) {
      return;
    }
    const ctx = this.ensureContext();
    if (!ctx) {
      return;
    }
    if (!this.ambientActive) {
      void this.startAmbient();
    }
  }

  toggleMute(): void {
    this.prefs = { muted: !this.prefs.muted };
    savePreferences(this.prefs);

    if (this.prefs.muted) {
      this.stopAmbient();
      this.updateGains(true);
    } else {
      this.ensureContext();
      this.updateGains(false);
      void this.playSfx('goal');
      void this.startAmbient();
    }

    this.emit();
  }

  // Smoothly ducks ambient background music during TTS playback and silences it completely during mic recording.
  setVoiceActivity(state: VoiceActivityState): void {
    if (this.voiceActivity === state) {
      return;
    }
    this.voiceActivity = state;
    this.updateGains(false);
  }

  async playSfx(name: SoundEffectName): Promise<void> {
    if (this.prefs.muted) {
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) {
      return;
    }

    const customBuffer = await this.loadAudioAsset(name, ctx);
    if (customBuffer !== 'missing') {
      const source = ctx.createBufferSource();
      source.buffer = customBuffer;
      source.connect(this.sfxGain);
      source.start();
      return;
    }

    this.synthesizeSfx(name, ctx, this.sfxGain);
  }

  private async startAmbient(): Promise<void> {
    if (this.ambientActive || this.prefs.muted) {
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx || !this.ambientGain) {
      return;
    }

    this.ambientActive = true;
    const customAmbient = await this.loadAudioAsset('ambient', ctx);

    // Bail out if user muted while asset check/decoding was in flight.
    if (!this.ambientActive || this.prefs.muted) {
      return;
    }

    if (customAmbient !== 'missing') {
      this.usingCustomAmbient = true;
      this.scheduleCustomAmbientCycle(ctx, customAmbient, ctx.currentTime + 0.05);
    } else {
      this.usingCustomAmbient = false;
      this.triggerGenerativeChord(ctx, this.ambientGain);
      this.generativeIntervalId = window.setInterval(() => {
        if (this.ctx && this.ambientGain && this.ambientActive && !this.prefs.muted) {
          this.triggerGenerativeChord(this.ctx, this.ambientGain);
        }
      }, 7200);
    }

    this.updateGains(false);
  }

  // Plays custom ambient.mp3 in an infinite loop with smooth fade-in, fade-out, and gentle boundary crossfade.
  private scheduleCustomAmbientCycle(ctx: AudioContext, buffer: AudioBuffer, plannedStart: number): void {
    if (!this.ambientActive || this.prefs.muted || !this.ambientGain) {
      return;
    }

    const duration = buffer.duration;
    if (!Number.isFinite(duration) || duration <= 0.2) {
      return;
    }

    const startTime = Math.max(ctx.currentTime + 0.04, plannedStart);
    const fadeSec = Math.min(4.0, Math.max(0.8, duration * 0.14));
    const overlapSec = Math.min(1.6, fadeSec * 0.45);
    const fadeOutStart = Math.max(startTime + fadeSec, startTime + duration - fadeSec);
    const endTime = startTime + duration;
    const nextCycleStart = Math.max(startTime + 0.5, endTime - overlapSec);

    const source = ctx.createBufferSource();
    source.buffer = buffer;

    const cycleGain = ctx.createGain();
    cycleGain.gain.setValueAtTime(0.0001, startTime);
    cycleGain.gain.linearRampToValueAtTime(1.0, startTime + fadeSec);
    cycleGain.gain.setValueAtTime(1.0, fadeOutStart);
    cycleGain.gain.linearRampToValueAtTime(0.0001, endTime);

    source.connect(cycleGain);
    cycleGain.connect(this.ambientGain);

    this.activeAmbientSources.add(source);
    source.onended = () => {
      this.activeAmbientSources.delete(source);
      try {
        source.disconnect();
        cycleGain.disconnect();
      } catch {
        // Ignore cleanup errors on already disconnected nodes.
      }
    };

    source.start(startTime);
    source.stop(endTime + 0.05);

    const scheduleLeadMs = Math.max(250, (nextCycleStart - ctx.currentTime - 2.0) * 1000);
    this.customLoopTimerId = window.setTimeout(() => {
      this.customLoopTimerId = null;
      if (this.ctx && this.ambientActive && !this.prefs.muted) {
        this.scheduleCustomAmbientCycle(this.ctx, buffer, nextCycleStart);
      }
    }, scheduleLeadMs);
  }

  private stopAmbient(): void {
    this.ambientActive = false;

    if (this.customLoopTimerId !== null) {
      window.clearTimeout(this.customLoopTimerId);
      this.customLoopTimerId = null;
    }

    if (this.generativeIntervalId !== null) {
      window.clearInterval(this.generativeIntervalId);
      this.generativeIntervalId = null;
    }

    this.activeAmbientSources.forEach((source) => {
      try {
        source.onended = null;
        source.stop();
        source.disconnect();
      } catch {
        // Ignore stop errors on already stopped buffer nodes.
      }
    });
    this.activeAmbientSources.clear();

    this.updateGains(true);
  }

  private updateGains(immediate: boolean): void {
    if (!this.ctx || !this.ambientGain || !this.sfxGain) {
      return;
    }

    const now = this.ctx.currentTime;
    const targetSfx = this.prefs.muted ? 0 : SFX_BASE_GAIN;
    this.sfxGain.gain.cancelScheduledValues(now);
    this.sfxGain.gain.setTargetAtTime(targetSfx, now, 0.04);

    const baseAmbientGain = this.usingCustomAmbient ? CUSTOM_AMBIENT_GAIN : GENERATIVE_AMBIENT_GAIN;
    let targetAmbient = 0;
    if (!this.prefs.muted && this.ambientActive) {
      targetAmbient =
        this.voiceActivity === 'recording'
          ? 0
          : this.voiceActivity === 'speaking'
            ? baseAmbientGain * 0.22
            : baseAmbientGain;
    }

    const rampConstant = immediate ? 0.04 : this.voiceActivity === 'recording' ? 0.05 : 0.35;
    this.ambientGain.gain.cancelScheduledValues(now);
    this.ambientGain.gain.setTargetAtTime(targetAmbient, now, rampConstant);
  }

  private async loadAudioAsset(name: string, ctx: AudioContext): Promise<AudioBuffer | 'missing'> {
    const cached = this.bufferCache.get(name);
    if (cached !== undefined) {
      return cached;
    }

    const inflight = this.loadingPromises.get(name);
    if (inflight) {
      return inflight;
    }

    const promise = (async (): Promise<AudioBuffer | 'missing'> => {
      try {
        // Use no-cache so browser always revalidates freshly added/replaced MP3 files instead of serving a stale SPA fallback.
        const response = await fetch(`/audio/${name}.mp3`, { cache: 'no-cache' });
        const contentType = (response.headers.get('content-type') ?? '').toLowerCase();
        // Reject SPA index.html fallback responses while still permitting audio/* or generic binary MIME types.
        if (!response.ok || contentType.includes('text/html')) {
          this.bufferCache.set(name, 'missing');
          return 'missing';
        }

        const arrayBuffer = await response.arrayBuffer();
        if (arrayBuffer.byteLength < 64) {
          this.bufferCache.set(name, 'missing');
          return 'missing';
        }

        const decoded = await ctx.decodeAudioData(arrayBuffer.slice(0));
        this.bufferCache.set(name, decoded);
        return decoded;
      } catch {
        this.bufferCache.set(name, 'missing');
        return 'missing';
      } finally {
        this.loadingPromises.delete(name);
      }
    })();

    this.loadingPromises.set(name, promise);
    return promise;
  }

  private triggerGenerativeChord(ctx: AudioContext, destination: AudioNode): void {
    const chord = AMBIENT_CHORDS[this.generativeChordIndex % AMBIENT_CHORDS.length];
    this.generativeChordIndex++;

    const now = ctx.currentTime;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(920, now);
    filter.Q.setValueAtTime(0.8, now);
    filter.connect(destination);

    const chordGain = ctx.createGain();
    chordGain.gain.setValueAtTime(0.0001, now);
    chordGain.gain.linearRampToValueAtTime(0.72 / chord.length, now + 1.8);
    chordGain.gain.linearRampToValueAtTime(0.58 / chord.length, now + 5.2);
    chordGain.gain.exponentialRampToValueAtTime(0.0001, now + 8.0);
    chordGain.connect(filter);

    chord.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      osc.detune.setValueAtTime(idx % 2 === 0 ? -4 : 4, now);
      osc.connect(chordGain);
      osc.start(now);
      osc.stop(now + 8.2);
    });

    // Layer one gentle Rhodes-like upper bell note for clear cozy musicality.
    const melodyFreq = chord[chord.length - 1] * 2;
    const bellOsc = ctx.createOscillator();
    const bellGain = ctx.createGain();
    bellOsc.type = 'sine';
    bellOsc.frequency.setValueAtTime(melodyFreq, now + 1.6);
    bellGain.gain.setValueAtTime(0.0001, now + 1.6);
    bellGain.gain.linearRampToValueAtTime(0.16, now + 1.68);
    bellGain.gain.exponentialRampToValueAtTime(0.0001, now + 4.4);
    bellOsc.connect(bellGain);
    bellGain.connect(filter);
    bellOsc.start(now + 1.6);
    bellOsc.stop(now + 4.5);
  }

  private synthesizeSfx(name: SoundEffectName, ctx: AudioContext, destination: AudioNode): void {
    const now = ctx.currentTime;

    const playTone = (
      freq: number,
      startOffset: number,
      duration: number,
      type: OscillatorType = 'sine',
      peakGain = 0.55,
    ) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const filter = ctx.createBiquadFilter();

      osc.type = type;
      osc.frequency.setValueAtTime(freq, now + startOffset);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2200, now + startOffset);

      gain.gain.setValueAtTime(0.0001, now + startOffset);
      gain.gain.linearRampToValueAtTime(peakGain, now + startOffset + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(destination);

      osc.start(now + startOffset);
      osc.stop(now + startOffset + duration + 0.02);
    };

    switch (name) {
      case 'goal':
        playTone(587.33, 0, 0.24, 'sine', 0.48); // D5
        playTone(880.0, 0.09, 0.34, 'sine', 0.52); // A5
        break;
      case 'drill-perfect':
        playTone(523.25, 0, 0.2, 'sine', 0.45); // C5
        playTone(659.25, 0.07, 0.22, 'sine', 0.48); // E5
        playTone(783.99, 0.14, 0.32, 'sine', 0.52); // G5
        break;
      case 'drill-almost':
        playTone(440.0, 0, 0.2, 'triangle', 0.36); // A4
        playTone(523.25, 0.1, 0.24, 'sine', 0.38); // C5
        break;
      case 'drill-incorrect':
        playTone(349.23, 0, 0.22, 'triangle', 0.34); // F4
        playTone(293.66, 0.11, 0.28, 'sine', 0.32); // D4
        break;
      case 'finish-happy':
        playTone(523.25, 0, 0.26, 'sine', 0.42); // C5
        playTone(659.25, 0.08, 0.3, 'sine', 0.44); // E5
        playTone(783.99, 0.16, 0.36, 'sine', 0.46); // G5
        playTone(1046.5, 0.24, 0.5, 'sine', 0.5); // C6
        break;
      case 'finish-neutral':
        playTone(440.0, 0, 0.28, 'sine', 0.34); // A4
        playTone(392.0, 0.14, 0.32, 'triangle', 0.32); // G4
        playTone(329.63, 0.28, 0.44, 'sine', 0.3); // E4
        break;
    }
  }
}

export const soundEngine = new AdaptiveSoundEngine();
