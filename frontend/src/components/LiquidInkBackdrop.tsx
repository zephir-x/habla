interface LiquidInkBackdropProps {
  topAccent?: boolean;
  subtle?: boolean;
}

// Universal luminous Vice grainy aurora mist backdrop isolated via CSS containment; animates only on focal hero cards.
export function LiquidInkBackdrop({ topAccent = false, subtle = false }: LiquidInkBackdropProps) {
  const cloudClass = subtle ? 'aurora-cloud' : 'aurora-cloud aurora-cloud-animated';

  return (
    <div
      className="aurora-backdrop-root pointer-events-none absolute inset-0 z-0 overflow-hidden rounded-[inherit]"
      aria-hidden="true"
    >
      {topAccent && <span className="vice-accent-strip" />}

      {/* Luminous Vice-pastel aurora clouds (GPU transform on hero cards; static zero-cost gradient on secondary cards) */}
      <div className={`absolute inset-0 ${subtle ? 'opacity-30' : 'opacity-50'}`}>
        <span className={`${cloudClass} aurora-cloud-violet`} />
        <span className={`${cloudClass} aurora-cloud-rose`} />
        <span className={`${cloudClass} aurora-cloud-peach`} />
      </div>

      {/* Lightweight static film-grain texture without mix-blend-mode compositing stalls */}
      <div className={`aurora-grain-layer absolute inset-0 ${subtle ? 'opacity-[0.025]' : 'opacity-[0.035]'}`} />

      {/* Gentle pearl-white center breathing zone so dark typography stays razor-sharp */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse at 50% 48%, rgba(255, 255, 255, 0.72) 0%, rgba(255, 255, 255, 0.22) 64%, transparent 100%)',
        }}
      />
    </div>
  );
}
