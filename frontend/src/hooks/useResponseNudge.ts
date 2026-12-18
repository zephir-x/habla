import { useCallback, useEffect, useRef, useState } from 'react';

const NUDGE_STORAGE_KEY = 'habla_nudge_timer_v1';
const NUDGE_TOTAL_SECONDS = 15;

// Shared preference listeners so toggling Tempo 15s syncs instantly between Rozmowa and Trening.
const enabledListeners = new Set<(next: boolean) => void>();

function readEnabledPreference(): boolean {
  try {
    const raw = localStorage.getItem(NUDGE_STORAGE_KEY);
    if (raw === '0' || raw === 'false') {
      return false;
    }
  } catch {
    // Ignore storage errors in restricted environments.
  }
  return true;
}

function writeEnabledPreference(next: boolean): void {
  try {
    localStorage.setItem(NUDGE_STORAGE_KEY, next ? '1' : '0');
  } catch {
    // Ignore storage errors in restricted environments.
  }
  enabledListeners.forEach((listener) => listener(next));
}

export interface ResponseNudgeControl {
  enabled: boolean;
  onToggle: () => void;
  secondsLeft: number;
  totalSeconds: number;
  isWaiting: boolean;
  armed: boolean;
  cycleId: number;
}

interface UseResponseNudgeOptions {
  armed: boolean;
  resetKey: string | number;
  quotes: readonly string[];
  onNudge?: () => void;
}

interface UseResponseNudgeResult extends ResponseNudgeControl {
  nudgeMessage: string | null;
  resetTimer: () => void;
}

// Gentle 15-second speaking-reflex timer that transitions Lucia into a playful waiting nudge without interrupting practice.
export function useResponseNudge({
  armed,
  resetKey,
  quotes,
  onNudge,
}: UseResponseNudgeOptions): UseResponseNudgeResult {
  const [enabled, setEnabled] = useState<boolean>(readEnabledPreference);
  const [secondsLeft, setSecondsLeft] = useState<number>(NUDGE_TOTAL_SECONDS);
  const [quoteIndex, setQuoteIndex] = useState<number | null>(null);
  const [manualResetTick, setManualResetTick] = useState<number>(0);
  const [cycleId, setCycleId] = useState<number>(0);

  const lastQuoteIndexRef = useRef<number>(-1);
  const quotesCountRef = useRef<number>(quotes.length);
  const onNudgeRef = useRef(onNudge);

  useEffect(() => {
    quotesCountRef.current = quotes.length;
  }, [quotes.length]);

  useEffect(() => {
    onNudgeRef.current = onNudge;
  }, [onNudge]);

  useEffect(() => {
    enabledListeners.add(setEnabled);
    return () => {
      enabledListeners.delete(setEnabled);
    };
  }, []);

  const toggleEnabled = useCallback(() => {
    writeEnabledPreference(!readEnabledPreference());
  }, []);

  const resetTimer = useCallback(() => {
    setManualResetTick((prev) => prev + 1);
  }, []);

  useEffect(() => {
    setQuoteIndex(null);
    setSecondsLeft(NUDGE_TOTAL_SECONDS);

    if (!enabled || !armed) {
      return;
    }

    setCycleId((prev) => prev + 1);
    const deadlineMs = Date.now() + NUDGE_TOTAL_SECONDS * 1000;
    let nudged = false;

    const intervalId = window.setInterval(() => {
      const remainingMs = deadlineMs - Date.now();
      if (remainingMs <= 0) {
        window.clearInterval(intervalId);
        setSecondsLeft(0);

        if (!nudged) {
          nudged = true;
          const poolSize = Math.max(1, quotesCountRef.current);
          let nextIdx = Math.floor(Math.random() * poolSize);
          if (poolSize > 1 && nextIdx === lastQuoteIndexRef.current) {
            nextIdx = (nextIdx + 1 + Math.floor(Math.random() * (poolSize - 1))) % poolSize;
          }
          lastQuoteIndexRef.current = nextIdx;
          setQuoteIndex(nextIdx);
          onNudgeRef.current?.();
        }
        return;
      }

      const nextSeconds = Math.ceil(remainingMs / 1000);
      setSecondsLeft((prev) => (prev === nextSeconds ? prev : nextSeconds));
    }, 200);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [armed, enabled, manualResetTick, resetKey]);

  const isWaiting = enabled && armed && quoteIndex !== null;
  const nudgeMessage = isWaiting && quotes.length > 0 ? quotes[quoteIndex % quotes.length] : null;

  return {
    enabled,
    onToggle: toggleEnabled,
    secondsLeft,
    totalSeconds: NUDGE_TOTAL_SECONDS,
    isWaiting,
    armed: enabled && armed,
    cycleId,
    nudgeMessage,
    resetTimer,
  };
}
