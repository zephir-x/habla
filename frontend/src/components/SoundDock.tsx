import { useEffect, useState } from 'react';
import { VolumeX } from 'lucide-react';
import { soundEngine, type SoundPreferences } from '../api/soundEngine';

// Unified floating bottom-right audio toggle capsule with animated Vice equalizer bars and uniform hover behavior.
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

  return (
    <button
      type="button"
      onClick={() => soundEngine.toggleMute()}
      title={isPlayingSound ? 'Wycisz muzykę i efekty dźwiękowe' : 'Włącz muzykę i efekty dźwiękowe'}
      aria-label={isPlayingSound ? 'Wycisz dźwięki aplikacji' : 'Włącz dźwięki aplikacji'}
      aria-pressed={isPlayingSound}
      className="studio-access-capsule fixed right-4 bottom-4 z-40 inline-flex w-fit items-center gap-2.5 rounded-full px-3.5 py-2 text-white shadow-[0_14px_30px_-14px_rgba(9,9,11,0.55)] sm:right-5 sm:bottom-5"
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

      <span className="font-mono text-[10px] font-medium uppercase tracking-wider">
        {isPlayingSound ? 'Audio' : 'Cisza'}
      </span>
    </button>
  );
}
