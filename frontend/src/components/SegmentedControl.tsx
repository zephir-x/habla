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

// Universal segmented tab switcher with a smoothly gliding obsidian active indicator pill.
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
}: SegmentedControlProps<T>) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const buttonRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [indicator, setIndicator] = useState<{ left: number; width: number; ready: boolean }>({
    left: 0,
    width: 0,
    ready: false,
  });

  const measure = useCallback(() => {
    const activeButton = buttonRefs.current[value];
    if (!activeButton) {
      return;
    }
    setIndicator({
      left: activeButton.offsetLeft,
      width: activeButton.offsetWidth,
      ready: true,
    });
  }, [value]);

  useLayoutEffect(() => {
    measure();

    const container = containerRef.current;
    if (!container || typeof ResizeObserver === 'undefined') {
      return;
    }

    const observer = new ResizeObserver(() => measure());
    observer.observe(container);
    return () => observer.disconnect();
  }, [measure, options]);

  return (
    <div
      ref={containerRef}
      role="tablist"
      className="relative inline-flex items-center rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] p-1"
    >
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute top-1 bottom-1 left-0 rounded-lg bg-[#09090B] shadow-sm ${
          indicator.ready
            ? 'opacity-100 transition-[transform,width] duration-300 ease-[cubic-bezier(0.34,1.3,0.64,1)]'
            : 'opacity-0'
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
            className={`relative z-10 rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors duration-200 ${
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
