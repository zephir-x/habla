import { useEffect, useState } from 'react';
import { VolumeX } from 'lucide-react';
import { soundEngine, type SoundPreferences } from '../api/soundEngine';
import { useI18n } from '../i18n/I18nContext';

interface SoundDockProps {
  variant?: 'floating' | 'navbar';
}

// Single shared gesture-unlock registration so navbar + floating variants never attach duplicate window listeners.
let gestureListenersAttached = false;
let mountedSoundDockCount = 0;

function handleGlobalUserGesture(): void {
  if (soundEngine.unlockFromGesture()) {
    detachGlobalGestureListeners();
  }
}

function attachGlobalGestureListeners(): void {
  if (gestureListenersAttached || typeof window === 'undefined') {
    return;
  }
  gestureListenersAttached = true;
  window.addEventListener('click', handleGlobalUserGesture, { passive: true });
  window.addEventListener('keydown', handleGlobalUserGesture, { passive: true });
  window.addEventListener('touchstart', handleGlobalUserGesture, { passive: true });
}

function detachGlobalGestureListeners(): void {
  if (!gestureListenersAttached || typeof window === 'undefined') {
    return;
  }
  gestureListenersAttached = false;
  window.removeEventListener('click', handleGlobalUserGesture);
  window.removeEventListener('keydown', handleGlobalUserGesture);
  window.removeEventListener('touchstart', handleGlobalUserGesture);
}

// Adaptive audio toggle: floats bottom-right on desktop and integrates cleanly into the mobile navbar so it never covers voice controls.
export function SoundDock({ variant = 'floating' }: SoundDockProps) {
  const { t } = useI18n();
  const [prefs, setPrefs] = useState<SoundPreferences>(() => soundEngine.getPreferences());

  useEffect(() => {
    mountedSoundDockCount++;
    soundEngine.prefetchAmbient();
    const unsubscribe = soundEngine.subscribe(setPrefs);
    attachGlobalGestureListeners();

    return () => {
      unsubscribe();
      mountedSoundDockCount = Math.max(0, mountedSoundDockCount - 1);
      if (mountedSoundDockCount === 0) {
        detachGlobalGestureListeners();
      }
    };
  }, []);

  const isEnabled = !prefs.muted;
  const isActivelyPlaying = prefs.isActive;
  const isNavbar = variant === 'navbar';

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
      className={
        isNavbar
          ? 'studio-access-capsule inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-white md:hidden'
          : 'studio-access-capsule fixed right-5 bottom-5 z-40 hidden w-fit items-center gap-2.5 rounded-full px-3.5 py-2 text-white shadow-[0_14px_30px_-14px_rgba(9,9,11,0.55)] md:inline-flex'
      }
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

      {!isNavbar && (
        <span className="font-mono text-[10px] font-medium uppercase tracking-wider">
          {isEnabled ? t.sound.audioLabel : t.sound.mutedLabel}
        </span>
      )}
    </button>
  );
}
