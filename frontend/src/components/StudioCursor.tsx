import { useEffect, useRef } from 'react';

const INTERACTIVE_SELECTOR =
  'button, a, select, [role="button"], [role="combobox"], [role="option"], .studio-interactive-row';
const TEXT_INPUT_SELECTOR = 'input[type="text"], input[type="password"], input[type="search"], textarea';

// Zero-rerender GPU ring-only cursor (hiding OS cursor on fine-pointer desktops) plus whisper-soft background aura.
export function StudioCursor() {
  const ringRef = useRef<HTMLDivElement | null>(null);
  const auraRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (
      typeof window === 'undefined' ||
      !window.matchMedia('(pointer: fine) and (hover: hover)').matches ||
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

    const tick = () => {
      ringX += (targetX - ringX) * 0.36;
      ringY += (targetY - ringY) * 0.36;
      auraX += (targetX - auraX) * 0.07;
      auraY += (targetY - auraY) * 0.07;

      ring.style.transform = `translate3d(${ringX.toFixed(1)}px, ${ringY.toFixed(1)}px, 0) translate(-50%, -50%)`;
      aura.style.transform = `translate3d(${auraX.toFixed(1)}px, ${auraY.toFixed(1)}px, 0) translate(-50%, -50%)`;

      const settled =
        Math.abs(targetX - ringX) < 0.15 &&
        Math.abs(targetY - ringY) < 0.15 &&
        Math.abs(targetX - auraX) < 0.4 &&
        Math.abs(targetY - auraY) < 0.4;

      if (settled) {
        rafId = null;
      } else {
        rafId = requestAnimationFrame(tick);
      }
    };

    const ensureLoop = () => {
      if (rafId === null) {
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
      const isText = Boolean(target?.closest(TEXT_INPUT_SELECTOR));
      const isInteractive = !isText && Boolean(target?.closest(INTERACTIVE_SELECTOR));

      ring.dataset.text = isText ? 'true' : 'false';
      ring.dataset.hover = isInteractive ? 'true' : 'false';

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
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('pointerup', handlePointerUp);
      document.removeEventListener('mouseleave', handlePointerLeave);
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
      }
    };
  }, []);

  return (
    <>
      <div ref={auraRef} className="studio-cursor-aura" aria-hidden="true" />
      <div ref={ringRef} className="studio-cursor-ring" aria-hidden="true" />
    </>
  );
}
