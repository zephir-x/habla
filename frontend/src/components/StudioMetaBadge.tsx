interface StudioMetaBadgeProps {
  label: string;
  value: string | number;
}

// Bespoke editorial telemetry badge with animated Vice gradient rim and signature diagonal slash divider.
export function StudioMetaBadge({ label, value }: StudioMetaBadgeProps) {
  return (
    <span className="studio-meta-badge inline-flex items-center gap-2 rounded-full px-3.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] select-none">
      <span className="text-[#52525B]">{label}</span>
      <span
        className="inline-block h-3 w-px shrink-0 rotate-[22deg] bg-gradient-to-b from-transparent via-[#A1A1AA] to-transparent"
        aria-hidden="true"
      />
      <span className="tabular-nums vice-gradient-text-flow">{value}</span>
    </span>
  );
}
