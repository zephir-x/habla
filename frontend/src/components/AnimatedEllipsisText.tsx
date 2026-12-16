import { Fragment } from 'react';

interface AnimatedEllipsisTextProps {
  text: string;
}

const ELLIPSIS_PATTERN = /(\.\.\.|…)/g;

// Renders text while animating every "..." sequence through a 1 -> 2 -> 3 dot loop with zero layout shift.
export function AnimatedEllipsisText({ text }: AnimatedEllipsisTextProps) {
  if (!text.includes('...') && !text.includes('…')) {
    return <>{text}</>;
  }

  const parts = text.split(ELLIPSIS_PATTERN);

  return (
    <>
      {parts.map((part, index) =>
        part === '...' || part === '…' ? (
          <span key={`ellipsis-${index}`} className="studio-ellipsis">
            <span className="studio-ellipsis-dot studio-ellipsis-dot-1">.</span>
            <span className="studio-ellipsis-dot studio-ellipsis-dot-2">.</span>
            <span className="studio-ellipsis-dot studio-ellipsis-dot-3">.</span>
          </span>
        ) : (
          <Fragment key={`seg-${index}`}>{part}</Fragment>
        ),
      )}
    </>
  );
}
