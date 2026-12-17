import { useCallback, useLayoutEffect, useRef, useState } from 'react';

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
}

interface SegmentedControlProps<T extends string> {
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (nextValue: T) => void;
}

// Universal segmented tab switcher with a gliding obsidian pill that preserves its exact coordinates across hidden-tab toggles.
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
}: SegmentedControlProps<T>) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const buttonRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const lastMeasuredValueRef = useRef<T | null>(null);
  const [indicator, setIndicator] = useState<{
    left: number;
    width: number;
    ready: boolean;
    animate: boolean;
  }>({
    left: 0,
    width: 0,
    ready: false,
    animate: false,
  });

  const measure = useCallback(
    (allowAnimate: boolean) => {
      const activeButton = buttonRefs.current[value];
      // Ignore zero-width measurements while a parent tab wrapper is display:none so the pill never resets to index 0.
      if (!activeButton || activeButton.offsetWidth === 0) {
        return;
      }

      const valueChanged = lastMeasuredValueRef.current !== null && lastMeasuredValueRef.current !== value;
      lastMeasuredValueRef.current = value;

      setIndicator((prev) => {
        const nextLeft = activeButton.offsetLeft;
        const nextWidth = activeButton.offsetWidth;
        if (prev.ready && prev.left === nextLeft && prev.width === nextWidth) {
          return prev;
        }
        return {
          left: nextLeft,
          width: nextWidth,
          ready: true,
          animate: allowAnimate && prev.ready && valueChanged,
        };
      });
    },
    [value],
  );

  useLayoutEffect(() => {
    measure(true);

    const container = containerRef.current;
    if (!container || typeof ResizeObserver === 'undefined') {
      return;
    }

    const observer = new ResizeObserver(() => measure(false));
    observer.observe(container);
    return () => observer.disconnect();
  }, [measure, options]);

  return (
    <div
      ref={containerRef}
      role="tablist"
      className="relative inline-flex max-w-full items-center rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] p-1"
    >
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute top-1 bottom-1 left-0 rounded-lg bg-[#09090B] shadow-sm ${
          !indicator.ready
            ? 'opacity-0'
            : indicator.animate
              ? 'opacity-100 transition-[transform,width] duration-[640ms] ease-[cubic-bezier(0.22,1,0.36,1)]'
              : 'opacity-100'
        }`}
        style={{
          width: `${indicator.width}px`,
          transform: `translate3d(${indicator.left}px, 0, 0)`,
        }}
      />

      {options.map((option) => {
        const isActive = option.value === value;
        return (
          <button
            key={option.value}
            ref={(el) => {
              buttonRefs.current[option.value] = el;
            }}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onChange(option.value)}
            className={`relative z-10 rounded-lg px-2.5 py-1.5 text-[11px] font-medium whitespace-nowrap transition-colors duration-300 sm:px-3 sm:text-xs ${
              isActive ? 'text-white' : 'text-[#52525B] hover:text-[#09090B]'
            }`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
