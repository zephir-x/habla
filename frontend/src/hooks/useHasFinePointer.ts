import { useEffect, useState } from 'react';

const FINE_POINTER_QUERY = '(pointer: fine) and (hover: hover) and (min-width: 768px)';

// Detects desktop-class fine pointer + keyboard viewports vs touch-first or narrow mobile screens.
export function useHasFinePointer(): boolean {
  const [hasFinePointer, setHasFinePointer] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) {
      return true;
    }
    return window.matchMedia(FINE_POINTER_QUERY).matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) {
      return;
    }

    const mediaQuery = window.matchMedia(FINE_POINTER_QUERY);
    const handleChange = (event: MediaQueryListEvent) => {
      setHasFinePointer(event.matches);
    };

    mediaQuery.addEventListener('change', handleChange);
    return () => mediaQuery.removeEventListener('change', handleChange);
  }, []);

  return hasFinePointer;
}
