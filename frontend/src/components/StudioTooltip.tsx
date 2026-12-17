import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { HelpCircle } from 'lucide-react';

interface TooltipPosition {
  top: number;
  left: number;
  placement: 'top' | 'bottom';
}

interface StudioTooltipProps {
  content: string;
  heading?: string;
  preferredSide?: 'top' | 'bottom';
  maxWidthClass?: string;
  children: ReactNode;
}

const VIEWPORT_PADDING = 12;
const GAP = 10;

function computeTooltipPosition(
  trigger: HTMLElement,
  preferredSide: 'top' | 'bottom',
  estimatedWidth: number,
  estimatedHeight: number,
): TooltipPosition {
  const rect = trigger.getBoundingClientRect();
  const vw = window.innerWidth;
  const vh = window.innerHeight;

  let placement: 'top' | 'bottom' = preferredSide;
  if (preferredSide === 'top' && rect.top < estimatedHeight + GAP + VIEWPORT_PADDING) {
    placement = 'bottom';
  } else if (preferredSide === 'bottom' && vh - rect.bottom < estimatedHeight + GAP + VIEWPORT_PADDING) {
    placement = 'top';
  }

  const centerX = rect.left + rect.width / 2;
  const halfWidth = Math.min(estimatedWidth, vw - VIEWPORT_PADDING * 2) / 2;
  const clampedCenterX = Math.min(
    vw - VIEWPORT_PADDING - halfWidth,
    Math.max(VIEWPORT_PADDING + halfWidth, centerX),
  );

  const top = placement === 'top' ? rect.top - GAP : rect.bottom + GAP;
  return { top, left: clampedCenterX, placement };
}

// Lightweight portaled obsidian tooltip with a Vice top hairline, viewport clamping, and keyboard focus support.
export function StudioTooltip({
  content,
  heading,
  preferredSide = 'top',
  maxWidthClass = 'max-w-[260px]',
  children,
}: StudioTooltipProps) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<TooltipPosition | null>(null);
  const triggerRef = useRef<HTMLSpanElement | null>(null);
  const openTimerRef = useRef<number | null>(null);
  const tooltipId = useId();

  const clearTimer = () => {
    if (openTimerRef.current !== null) {
      window.clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
  };

  const updatePos = useCallback(() => {
    const el = triggerRef.current;
    if (!el) {
      return;
    }
    setPosition(computeTooltipPosition(el, preferredSide, 260, heading ? 88 : 68));
  }, [heading, preferredSide]);

  const scheduleOpen = () => {
    clearTimer();
    openTimerRef.current = window.setTimeout(() => {
      updatePos();
      setOpen(true);
    }, 220);
  };

  const openImmediately = () => {
    clearTimer();
    updatePos();
    setOpen(true);
  };

  const close = () => {
    clearTimer();
    setOpen(false);
  };

  useEffect(() => {
    if (!open) {
      return;
    }

    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };
    const handleScrollOrResize = () => updatePos();

    window.addEventListener('keydown', handleKey);
    window.addEventListener('scroll', handleScrollOrResize, true);
    window.addEventListener('resize', handleScrollOrResize);
    return () => {
      window.removeEventListener('keydown', handleKey);
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
    };
  }, [open, updatePos]);

  useEffect(() => {
    return () => clearTimer();
  }, []);

  return (
    <span
      ref={triggerRef}
      className="inline-flex items-center"
      onMouseEnter={scheduleOpen}
      onMouseLeave={close}
      onFocus={openImmediately}
      onBlur={close}
      aria-describedby={open ? tooltipId : undefined}
    >
      {children}
      {open &&
        position &&
        createPortal(
          <div
            id={tooltipId}
            role="tooltip"
            style={{
              top: `${position.top}px`,
              left: `${position.left}px`,
              transform: position.placement === 'top' ? 'translate(-50%, -100%)' : 'translate(-50%, 0)',
            }}
            className={`studio-tooltip-enter pointer-events-none fixed z-80 w-max ${maxWidthClass} overflow-hidden rounded-xl border border-ink-body bg-ink px-3.5 py-2.5 text-left text-[11.5px] leading-relaxed text-zinc-200 shadow-[0_18px_38px_-14px_rgba(9,9,11,0.55)]`}
          >
            <div className="pointer-events-none absolute inset-x-0 top-0 h-0.5 vice-gradient-bg" aria-hidden="true" />
            {heading && (
              <div className="mb-1 font-mono text-[9.5px] font-semibold uppercase tracking-[0.14em] text-vice-pink">
                {heading}
              </div>
            )}
            <p className="text-zinc-200">{content}</p>
          </div>,
          document.body,
        )}
    </span>
  );
}

interface InfoHintProps {
  content: string;
  heading?: string;
  ariaLabel: string;
  preferredSide?: 'top' | 'bottom';
}

// Compact '?' micro-context icon working cleanly via hover/focus on desktop and tap-to-toggle on touch devices.
export function InfoHint({
  content,
  heading,
  ariaLabel,
  preferredSide = 'top',
}: InfoHintProps) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<TooltipPosition | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const tooltipId = useId();

  const updatePos = useCallback(() => {
    const el = buttonRef.current;
    if (!el) {
      return;
    }
    setPosition(computeTooltipPosition(el, preferredSide, 268, heading ? 92 : 72));
  }, [heading, preferredSide]);

  useEffect(() => {
    if (!open) {
      return;
    }

    const handleOutside = (event: MouseEvent | TouchEvent) => {
      if (buttonRef.current && !buttonRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };
    const handleScrollOrResize = () => updatePos();

    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside, { passive: true });
    window.addEventListener('keydown', handleKey);
    window.addEventListener('scroll', handleScrollOrResize, true);
    window.addEventListener('resize', handleScrollOrResize);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
      window.removeEventListener('keydown', handleKey);
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
    };
  }, [open, updatePos]);

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-describedby={open ? tooltipId : undefined}
        onMouseEnter={() => {
          updatePos();
          setOpen(true);
        }}
        onMouseLeave={() => setOpen(false)}
        onFocus={() => {
          updatePos();
          setOpen(true);
        }}
        onBlur={() => setOpen(false)}
        onClick={(event) => {
          event.stopPropagation();
          updatePos();
          setOpen((prev) => !prev);
        }}
        className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-ink-icon transition-colors hover:text-vice-pink focus-visible:text-vice-pink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vice-pink"
      >
        <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
      </button>

      {open &&
        position &&
        createPortal(
          <div
            id={tooltipId}
            role="tooltip"
            style={{
              top: `${position.top}px`,
              left: `${position.left}px`,
              transform: position.placement === 'top' ? 'translate(-50%, -100%)' : 'translate(-50%, 0)',
            }}
            className="studio-tooltip-enter pointer-events-none fixed z-80 w-max max-w-67 overflow-hidden rounded-xl border border-ink-body bg-ink px-3.5 py-2.5 text-left text-[11.5px] leading-relaxed text-zinc-200 shadow-[0_18px_38px_-14px_rgba(9,9,11,0.55)]"
          >
            <div className="pointer-events-none absolute inset-x-0 top-0 h-0.5 vice-gradient-bg" aria-hidden="true" />
            {heading && (
              <div className="mb-1 font-mono text-[9.5px] font-semibold uppercase tracking-[0.14em] text-vice-pink">
                {heading}
              </div>
            )}
            <p className="text-zinc-200">{content}</p>
          </div>,
          document.body,
        )}
    </>
  );
}
