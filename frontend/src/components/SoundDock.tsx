import { useEffect, useState } from 'react';
import { Music, Volume2, VolumeX } from 'lucide-react';
import { soundEngine, type SoundPreferences } from '../api/soundEngine';

// Compact floating bottom-right audio control capsule with animated Vice equalizer bars and diagonal slash divider.
export function SoundDock() {
  const [prefs, setPrefs] = useState<SoundPreferences>(() => soundEngine.getPreferences());

  useEffect(() => {
    const unsubscribe = soundEngine.subscribe(setPrefs);

    const handleFirstGesture = () => {
      soundEngine.unlockFromGesture();
      window.removeEventListener('pointerdown', handleFirstGesture);
      window.removeEventListener('keydown', handleFirstGesture);
    };

    window.addEventListener('pointerdown', handleFirstGesture, { passive: true });
    window.addEventListener('keydown', handleFirstGesture, { passive: true });

    return () => {
      unsubscribe();
      window.removeEventListener('pointerdown', handleFirstGesture);
      window.removeEventListener('keydown', handleFirstGesture);
    };
  }, []);

  const isPlayingSound = !prefs.muted;
  const isAmbientOn = !prefs.muted && prefs.ambientEnabled;

  return (
    <div
      className="studio-access-capsule fixed right-4 bottom-4 z-40 inline-flex w-fit items-center overflow-hidden rounded-full shadow-[0_14px_30px_-14px_rgba(9,9,11,0.55)] sm:right-5 sm:bottom-5"
      role="region"
      aria-label="Sterowanie dźwiękiem"
    >
      <button
        type="button"
        onClick={() => soundEngine.toggleMute()}
        title={isPlayingSound ? 'Wycisz dźwięki i muzykę' : 'Włącz dźwięki aplikacji'}
        aria-label={isPlayingSound ? 'Wycisz dźwięki aplikacji' : 'Włącz dźwięki aplikacji'}
        aria-pressed={isPlayingSound}
        className="inline-flex items-center gap-2 py-2 pr-2.5 pl-3.5 text-white transition-colors hover:bg-zinc-900"
      >
        {isPlayingSound ? (
          <span className="flex h-3.5 items-end gap-[2.5px]" aria-hidden="true">
            <span className="sound-eq-bar sound-eq-bar-1 w-[2.5px] rounded-full vice-gradient-bg" />
            <span className="sound-eq-bar sound-eq-bar-2 w-[2.5px] rounded-full vice-gradient-bg" />
            <span className="sound-eq-bar sound-eq-bar-3 w-[2.5px] rounded-full vice-gradient-bg" />
          </span>
        ) : (
          <VolumeX className="h-3.5 w-3.5 text-zinc-400" />
        )}

        <span className="hidden font-mono text-[10px] font-medium uppercase tracking-wider sm:inline">
          {isPlayingSound ? 'Audio' : 'Cisza'}
        </span>
      </button>

      {/* Diagonal slash divider matching the top studio navbar */}
      <span
        className="mx-0.5 inline-block h-4 w-px shrink-0 rotate-[22deg] bg-gradient-to-b from-transparent via-zinc-500 to-transparent"
        aria-hidden="true"
      />

      <button
        type="button"
        onClick={() => soundEngine.toggleAmbient()}
        title={isAmbientOn ? 'Wyłącz muzykę w tle (zostaw efekty SFX)' : 'Włącz cichą muzykę w tle'}
        aria-label={isAmbientOn ? 'Wyłącz muzykę w tle' : 'Włącz cichą muzykę w tle'}
        aria-pressed={isAmbientOn}
        className={`inline-flex items-center justify-center py-2 pr-3.5 pl-2.5 transition-colors hover:bg-zinc-900 ${
          isAmbientOn ? 'text-[#EC4899]' : 'text-zinc-500 hover:text-zinc-200'
        }`}
      >
        {isAmbientOn ? <Music className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5 opacity-60" />}
      </button>
    </div>
  );
}
