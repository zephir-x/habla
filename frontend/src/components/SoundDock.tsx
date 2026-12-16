import { useEffect, useState } from 'react';
import { VolumeX } from 'lucide-react';
import { soundEngine, type SoundPreferences } from '../api/soundEngine';
import { useI18n } from '../i18n/I18nContext';

// Unified floating bottom-right audio toggle capsule with autoplay-aware equalizer state and instant gesture unlock.
export function SoundDock() {
  const { t } = useI18n();
  const [prefs, setPrefs] = useState<SoundPreferences>(() => soundEngine.getPreferences());

  useEffect(() => {
    soundEngine.prefetchAmbient();
    const unsubscribe = soundEngine.subscribe(setPrefs);

    const handleUserGesture = () => {
      if (soundEngine.unlockFromGesture()) {
        window.removeEventListener('click', handleUserGesture);
        window.removeEventListener('keydown', handleUserGesture);
        window.removeEventListener('touchstart', handleUserGesture);
      }
    };

    window.addEventListener('click', handleUserGesture, { passive: true });
    window.addEventListener('keydown', handleUserGesture, { passive: true });
    window.addEventListener('touchstart', handleUserGesture, { passive: true });

    return () => {
      unsubscribe();
      window.removeEventListener('click', handleUserGesture);
      window.removeEventListener('keydown', handleUserGesture);
      window.removeEventListener('touchstart', handleUserGesture);
    };
  }, []);

  const isEnabled = !prefs.muted;
  const isActivelyPlaying = prefs.isActive;

  return (
    <button
      type="button"
      onClick={(event) => {
        event.stopPropagation();
        soundEngine.toggleMute();
      }}
      title={
        !isEnabled
          ? t.sound.unmuteTitle
          : isActivelyPlaying
            ? t.sound.muteTitle
            : t.sound.activateTitle
      }
      aria-label={isEnabled ? t.sound.muteAria : t.sound.unmuteAria}
      aria-pressed={isActivelyPlaying}
      className="studio-access-capsule fixed right-4 bottom-4 z-40 inline-flex w-fit items-center gap-2.5 rounded-full px-3.5 py-2 text-white shadow-[0_14px_30px_-14px_rgba(9,9,11,0.55)] sm:right-5 sm:bottom-5"
    >
      {isEnabled ? (
        <span className="flex h-3.5 items-end gap-[2.5px]" aria-hidden="true">
          <span
            className={`w-[2.5px] rounded-full vice-gradient-bg ${
              isActivelyPlaying ? 'sound-eq-bar sound-eq-bar-1' : 'h-[5px] opacity-55'
            }`}
          />
          <span
            className={`w-[2.5px] rounded-full vice-gradient-bg ${
              isActivelyPlaying ? 'sound-eq-bar sound-eq-bar-2' : 'h-[9px] opacity-55'
            }`}
          />
          <span
            className={`w-[2.5px] rounded-full vice-gradient-bg ${
              isActivelyPlaying ? 'sound-eq-bar sound-eq-bar-3' : 'h-[6px] opacity-55'
            }`}
          />
        </span>
      ) : (
        <VolumeX className="h-3.5 w-3.5 text-zinc-400" />
      )}

      <span className="font-mono text-[10px] font-medium uppercase tracking-wider">
        {isEnabled ? t.sound.audioLabel : t.sound.mutedLabel}
      </span>
    </button>
  );
}
