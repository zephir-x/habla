import { useEffect, useRef } from 'react';
import { useHasFinePointer } from '../hooks/useHasFinePointer';

const INTERACTIVE_SELECTOR =
  'button, a, select, [role="button"], [role="combobox"], [role="option"], .studio-interactive-row';
const TEXT_INPUT_SELECTOR = 'input[type="text"], input[type="password"], input[type="search"], textarea';

// Zero-rerender GPU ring-only cursor with delta-time smoothing, cached hit-testing, and blur-free whisper background aura.
export function StudioCursor() {
  const hasFinePointer = useHasFinePointer();
  const ringRef = useRef<HTMLDivElement | null>(null);
  const auraRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (
      typeof window === 'undefined' ||
      !hasFinePointer ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }

    const ring = ringRef.current;
    const aura = auraRef.current;
    if (!ring || !aura) {
      return;
    }

    document.documentElement.classList.add('has-studio-cursor');

    let targetX = -200;
    let targetY = -200;
    let ringX = -200;
    let ringY = -200;
    let auraX = -200;
    let auraY = -200;
    let visible = false;
    let rafId: number | null = null;
    let lastFrameTime = 0;

    // Cache last hovered element and dataset states so high-Hz mouse movement causes zero redundant DOM mutations.
    let lastTarget: Element | null = null;
    let lastIsText = false;
    let lastIsInteractive = false;

    const tick = (now: number) => {
      const dt = lastFrameTime > 0 ? Math.min(0.05, Math.max(0.001, (now - lastFrameTime) / 1000)) : 1 / 60;
      lastFrameTime = now;

      const ringAlpha = 1 - Math.exp(-44 * dt);
      const auraAlpha = 1 - Math.exp(-7 * dt);

      ringX += (targetX - ringX) * ringAlpha;
      ringY += (targetY - ringY) * ringAlpha;
      auraX += (targetX - auraX) * auraAlpha;
      auraY += (targetY - auraY) * auraAlpha;

      ring.style.transform = `translate3d(${ringX.toFixed(1)}px, ${ringY.toFixed(1)}px, 0) translate(-50%, -50%)`;
      aura.style.transform = `translate3d(${auraX.toFixed(1)}px, ${auraY.toFixed(1)}px, 0) translate(-50%, -50%)`;

      const settled =
        Math.abs(targetX - ringX) < 0.25 &&
        Math.abs(targetY - ringY) < 0.25 &&
        Math.abs(targetX - auraX) < 0.6 &&
        Math.abs(targetY - auraY) < 0.6;

      if (settled) {
        ring.style.transform = `translate3d(${targetX.toFixed(1)}px, ${targetY.toFixed(1)}px, 0) translate(-50%, -50%)`;
        aura.style.transform = `translate3d(${targetX.toFixed(1)}px, ${targetY.toFixed(1)}px, 0) translate(-50%, -50%)`;
        rafId = null;
        lastFrameTime = 0;
      } else {
        rafId = requestAnimationFrame(tick);
      }
    };

    const ensureLoop = () => {
      if (rafId === null) {
        lastFrameTime = 0;
        rafId = requestAnimationFrame(tick);
      }
    };

    const handlePointerMove = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') {
        return;
      }

      targetX = event.clientX;
      targetY = event.clientY;

      if (!visible) {
        visible = true;
        ringX = targetX;
        ringY = targetY;
        auraX = targetX;
        auraY = targetY;
        ring.dataset.visible = 'true';
        aura.dataset.visible = 'true';
      }

      const target = event.target instanceof Element ? event.target : null;
      if (target !== lastTarget) {
        lastTarget = target;
        const isText = Boolean(target?.closest(TEXT_INPUT_SELECTOR));
        const isInteractive = !isText && Boolean(target?.closest(INTERACTIVE_SELECTOR));

        if (isText !== lastIsText) {
          lastIsText = isText;
          ring.dataset.text = isText ? 'true' : 'false';
        }
        if (isInteractive !== lastIsInteractive) {
          lastIsInteractive = isInteractive;
          ring.dataset.hover = isInteractive ? 'true' : 'false';
        }
      }

      ensureLoop();
    };

    const handlePointerDown = (event: PointerEvent) => {
      if (event.pointerType === 'mouse') {
        ring.dataset.pressed = 'true';
      }
    };

    const handlePointerUp = () => {
      ring.dataset.pressed = 'false';
    };

    const handlePointerLeave = () => {
      visible = false;
      lastTarget = null;
      lastIsText = false;
      lastIsInteractive = false;
      ring.dataset.visible = 'false';
      aura.dataset.visible = 'false';
      ring.dataset.hover = 'false';
      ring.dataset.pressed = 'false';
      ring.dataset.text = 'false';
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerdown', handlePointerDown, { passive: true });
    window.addEventListener('pointerup', handlePointerUp, { passive: true });
    document.addEventListener('mouseleave', handlePointerLeave);

    return () => {
      document.documentElement.classList.remove('has-studio-cursor');
      ring.dataset.visible = 'false';
      aura.dataset.visible = 'false';
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('pointerup', handlePointerUp);
      document.removeEventListener('mouseleave', handlePointerLeave);
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
      }
    };
  }, [hasFinePointer]);

  return (
    <>
      <div ref={auraRef} className="studio-cursor-aura" aria-hidden="true" />
      <div ref={ringRef} className="studio-cursor-ring" aria-hidden="true" />
    </>
  );
}
