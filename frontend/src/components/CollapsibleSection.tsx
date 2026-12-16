import type { ReactNode } from 'react';

interface CollapsibleSectionProps {
  isOpen: boolean;
  children: ReactNode;
  showBottomFade?: boolean;
  className?: string;
}

// Universal CSS-grid accordion with smooth open/close height interpolation and optional Vice-tinted bottom fade edge.
export function CollapsibleSection({
  isOpen,
  children,
  showBottomFade = false,
  className = '',
}: CollapsibleSectionProps) {
  return (
    <div
      aria-hidden={!isOpen}
      className={`grid transition-[grid-template-rows,opacity] duration-[760ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
        isOpen ? 'grid-rows-[1fr] opacity-100' : 'pointer-events-none grid-rows-[0fr] opacity-0'
      } ${className}`}
    >
      <div className="relative min-h-0 overflow-hidden">
        {children}
        {showBottomFade && (
          <div
            className="studio-collapse-fade-bottom pointer-events-none absolute right-0 bottom-0 left-0 h-5"
            aria-hidden="true"
          />
        )}
      </div>
    </div>
  );
}
