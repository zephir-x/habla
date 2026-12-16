import { useId } from 'react';

interface LiquidInkBackdropProps {
  topAccent?: boolean;
  subtle?: boolean;
}

// Universal soft-feathered white-and-graphite organic liquid shapes backdrop with calm counter-rotating GPU layers.
export function LiquidInkBackdrop({ topAccent = false, subtle = false }: LiquidInkBackdropProps) {
  const uid = useId().replace(/:/g, '');
  const gradMainId = `liquid-ink-main-${uid}`;
  const gradAltId = `liquid-ink-alt-${uid}`;

  return (
    <div
      className="pointer-events-none absolute inset-0 z-0 overflow-hidden rounded-[inherit]"
      aria-hidden="true"
    >
      {topAccent && <span className="absolute inset-x-0 top-0 z-10 block h-[2px] vice-gradient-flow" />}

      {/* Oversized softly blurred SVG canvas eliminates hard edges while keeping distinct organic fluid lobes */}
      <svg
        viewBox="0 0 600 600"
        preserveAspectRatio="xMidYMid slice"
        className={`absolute -inset-[26%] h-[152%] w-[152%] blur-[8px] select-none ${subtle ? 'opacity-75' : 'opacity-100'}`}
      >
        <defs>
          <linearGradient id={gradMainId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#D4D4D8" />
            <stop offset="52%" stopColor="#71717A" />
            <stop offset="100%" stopColor="#18181B" />
          </linearGradient>
          <linearGradient id={gradAltId} x1="100%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#E4E4E7" />
            <stop offset="55%" stopColor="#52525B" />
            <stop offset="100%" stopColor="#09090B" />
          </linearGradient>
        </defs>

        {/* Layer A: Primary organic metaball lobes revolving clockwise */}
        <g className="liquid-orbit-cw" fill={`url(#${gradMainId})`} fillOpacity="0.085">
          <path d="M96,128 C122,74 206,68 238,118 C258,148 228,176 246,204 C264,232 232,272 184,264 C132,256 124,212 96,192 C66,170 74,168 96,128 Z" />
          <path d="M362,84 C434,54 516,96 510,164 C506,208 462,212 436,242 C412,268 424,306 382,312 C336,318 318,266 340,224 C362,182 316,104 362,84 Z" />
          <path d="M74,344 C118,302 204,316 218,376 C228,420 184,438 192,474 C200,510 144,536 100,504 C54,470 42,374 74,344 Z" />
          <path d="M332,424 C382,386 486,396 520,446 C546,484 504,534 446,528 C394,522 374,492 336,482 C298,472 296,450 332,424 Z" />
        </g>

        {/* Layer B: Counter-rotating organic amoeba shapes gliding past Layer A */}
        <g className="liquid-orbit-ccw" fill={`url(#${gradAltId})`} fillOpacity="0.065">
          <path d="M254,142 C292,102 358,124 352,182 C348,224 304,236 286,274 C268,312 214,308 206,262 C198,218 224,174 254,142 Z" />
          <path d="M432,256 C482,232 544,274 532,332 C522,382 464,398 426,374 C388,350 402,318 386,294 C372,272 396,274 432,256 Z" />
          <path d="M214,386 C262,344 342,356 352,412 C360,458 318,504 264,510 C210,516 178,474 196,436 C208,410 188,408 214,386 Z" />
          <path d="M56,226 C92,202 146,232 138,278 C132,314 82,326 54,302 C28,280 30,244 56,226 Z" />
        </g>

        {/* Layer C: Clustered satellite bubbles & micro-droplets with gentle buoyant sway */}
        <g className="liquid-bubbles-sway" fill={`url(#${gradMainId})`} fillOpacity="0.105">
          <circle cx="284" cy="96" r="14" />
          <circle cx="312" cy="112" r="7" />
          <circle cx="264" cy="114" r="5" />

          <circle cx="156" cy="296" r="16" />
          <circle cx="184" cy="316" r="8" />
          <circle cx="132" cy="316" r="5.5" />

          <circle cx="448" cy="212" r="13" />
          <circle cx="474" cy="228" r="7" />
          <circle cx="426" cy="226" r="4.5" />

          <circle cx="364" cy="364" r="15" />
          <circle cx="390" cy="382" r="8" />
          <circle cx="342" cy="384" r="5" />

          <circle cx="242" cy="526" r="12" />
          <circle cx="268" cy="536" r="6" />

          <circle cx="518" cy="396" r="11" />
          <circle cx="88" cy="492" r="10" />
        </g>
      </svg>

      {/* Soft center-preserving alabaster veil so dark typography stays effortlessly crisp */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse at 50% 48%, rgba(255, 255, 255, 0.52) 0%, rgba(255, 255, 255, 0.12) 68%, transparent 100%)',
        }}
      />
    </div>
  );
}
