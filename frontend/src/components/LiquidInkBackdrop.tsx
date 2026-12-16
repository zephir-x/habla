interface LiquidInkBackdropProps {
  topAccent?: boolean;
  subtle?: boolean;
}

// Universal luminous Vice grainy aurora mist backdrop (soft lilac, rose, warm peach + zero-cost tactile film grain).
export function LiquidInkBackdrop({ topAccent = false, subtle = false }: LiquidInkBackdropProps) {
  return (
    <div
      className="pointer-events-none absolute inset-0 z-0 overflow-hidden rounded-[inherit]"
      aria-hidden="true"
    >
      {topAccent && <span className="absolute inset-x-0 top-0 z-10 block h-[2px] vice-gradient-flow" />}

      {/* Luminous drifting Vice-pastel aurora clouds (pure radial-gradient + GPU transform, zero dirty gray blur) */}
      <div className={`absolute inset-0 ${subtle ? 'opacity-30' : 'opacity-50'}`}>
        <span className="aurora-cloud aurora-cloud-violet" />
        <span className="aurora-cloud aurora-cloud-rose" />
        <span className="aurora-cloud aurora-cloud-peach" />
      </div>

      {/* Crisp static SVG fractal-noise film grain texture (zero per-frame GPU filter cost) */}
      <div className={`aurora-grain-layer absolute inset-0 ${subtle ? 'opacity-[0.02]' : 'opacity-[0.03]'}`} />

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
