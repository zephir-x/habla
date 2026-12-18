import type { ReactNode } from 'react';

interface CollapsibleSectionProps {
  isOpen: boolean;
  children: ReactNode;
  className?: string;
}

// Universal CSS-grid accordion with smooth open/close height interpolation.
export function CollapsibleSection({ isOpen, children, className = '' }: CollapsibleSectionProps) {
  return (
    <div
      aria-hidden={!isOpen}
      className={`grid transition-[grid-template-rows,opacity] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
        isOpen ? 'grid-rows-[1fr] opacity-100' : 'pointer-events-none grid-rows-[0fr] opacity-0'
      } ${className}`}
    >
      <div className="min-h-0 overflow-hidden">{children}</div>
    </div>
  );
}
