import { useId, type KeyboardEvent } from 'react';
import type { TenseDefinition, TenseId } from '../data/guideData';
import type { UiLang } from '../types/api';

function handleSvgKeyActivate(event: KeyboardEvent<SVGGElement>, onActivate: () => void) {
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    onActivate();
  }
}

interface InteractiveTenseAxisSvgProps {
  tenses: readonly TenseDefinition[];
  visibleIds: ReadonlySet<TenseId>;
  primaryId: TenseId;
  compareId: TenseId | null;
  lang: UiLang;
  onSelect: (id: TenseId) => void;
}

const TENSE_NODE_POS: Record<TenseId, { x: number; y: number; labelY: number; stemEndY?: number; accent: string }> = {
  imperfecto: { x: 88, y: 92, labelY: 132, accent: 'var(--color-vice-orange)' },
  indefinido: { x: 196, y: 74, labelY: 132, accent: 'var(--color-vice-orange)' },
  perfecto: { x: 308, y: 92, labelY: 132, accent: 'var(--color-vice-orange)' },
  presente: { x: 382, y: 92, labelY: 152, stemEndY: 139, accent: 'var(--color-vice-pink)' },
  gerundio: { x: 446, y: 66, labelY: 44, accent: 'var(--color-vice-pink)' },
  ir_a: { x: 532, y: 92, labelY: 132, accent: 'var(--color-vice-violet)' },
  futuro: { x: 646, y: 92, labelY: 132, accent: 'var(--color-vice-violet)' },
  condicional: { x: 694, y: 58, labelY: 40, accent: 'var(--color-vice-violet)' },
  imperativo: { x: 858, y: 64, labelY: 44, accent: 'var(--color-ink)' },
  subjuntivo: { x: 858, y: 112, labelY: 140, accent: 'var(--color-ink)' },
};

// Interactive blueprint timeline mapping all 10 A1-A2 tenses and separating moods onto their own right-hand orbit.
export function InteractiveTenseAxisSvg({
  tenses,
  visibleIds,
  primaryId,
  compareId,
  lang,
  onSelect,
}: InteractiveTenseAxisSvgProps) {
  const gradId = useId();
  const isEn = lang === 'en';

  const tenseOpacity = (id: TenseId) => {
    if (!visibleIds.has(id)) {
      return 0.2;
    }
    if (id === primaryId || id === compareId) {
      return 1;
    }
    return 0.68;
  };

  return (
    <svg
      viewBox="0 0 960 166"
      role="group"
      aria-label={isEn ? 'Interactive Spanish A1-A2 tense timeline' : 'Interaktywna oś czasów hiszpańskich A1-A2'}
      className="h-auto w-full select-none"
    >
      <defs>
        <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="var(--color-vice-orange)" />
          <stop offset="50%" stopColor="var(--color-vice-pink)" />
          <stop offset="100%" stopColor="var(--color-vice-violet)" />
        </linearGradient>
      </defs>

      {/* Subtle architectural corner ticks and zone captions */}
      <text x="188" y="18" textAnchor="middle" fill="var(--color-vice-orange-deep)" fontSize="9.5" fontFamily="JetBrains Mono, monospace" fontWeight="600" letterSpacing="1.8">
        {isEn ? 'PAST' : 'PRZESZŁOŚĆ'}
      </text>
      <text x="382" y="18" textAnchor="middle" fill="var(--color-vice-pink-deep)" fontSize="9.5" fontFamily="JetBrains Mono, monospace" fontWeight="700" letterSpacing="1.8">
        {isEn ? 'NOW' : 'TERAZ'}
      </text>
      <text x="580" y="18" textAnchor="middle" fill="var(--color-vice-violet-deep)" fontSize="9.5" fontFamily="JetBrains Mono, monospace" fontWeight="600" letterSpacing="1.8">
        {isEn ? 'FUTURE / WOULD' : 'PRZYSZŁOŚĆ'}
      </text>
      <text x="858" y="18" textAnchor="middle" fill="var(--color-ink-subtle)" fontSize="9.5" fontFamily="JetBrains Mono, monospace" fontWeight="600" letterSpacing="1.8">
        {isEn ? 'MOODS' : 'TRYBY'}
      </text>

      {/* Main chronological rail + NOW meridian + mood-zone divider */}
      <line x1="28" y1="92" x2="736" y2="92" stroke="var(--color-hairline-strong)" strokeWidth="1.75" />
      <path d="M 730 86.5 L 740 92 L 730 97.5" fill="none" stroke="var(--color-hairline-strong)" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
      <line x1="382" y1="26" x2="382" y2="112" stroke="var(--color-vice-pink)" strokeOpacity="0.4" strokeWidth="1.25" strokeDasharray="3 4" />
      <line x1="766" y1="22" x2="766" y2="150" stroke="var(--color-hairline)" strokeWidth="1.25" strokeDasharray="4 4" />
      <ellipse cx="858" cy="88" rx="68" ry="34" fill="none" stroke="var(--color-hairline-strong)" strokeWidth="1" strokeDasharray="3 4" opacity="0.7" />

      {/* Meaning-encoded geometric glyphs behind each node */}
      <path
        d="M 46 92 Q 60 76, 74 92 T 102 92 T 130 92"
        fill="none"
        stroke="var(--color-vice-orange)"
        strokeWidth="3"
        strokeLinecap="round"
        opacity={tenseOpacity('imperfecto')}
        className="transition-opacity duration-250"
      />
      <line
        x1="196"
        y1="74"
        x2="196"
        y2="104"
        stroke="var(--color-vice-orange)"
        strokeWidth="2"
        strokeDasharray="3 3"
        opacity={tenseOpacity('indefinido')}
        className="transition-opacity duration-250"
      />
      <rect
        x="258"
        y="78"
        width="120"
        height="28"
        rx="8"
        fill={`url(#${gradId})`}
        fillOpacity={primaryId === 'perfecto' ? 0.16 : 0.08}
        stroke="var(--color-vice-orange)"
        strokeWidth={primaryId === 'perfecto' ? 1.8 : 1.25}
        opacity={tenseOpacity('perfecto')}
        className="transition-opacity duration-250"
      />
      <path
        d="M 388 86 Q 416 66, 440 66"
        fill="none"
        stroke="var(--color-vice-pink)"
        strokeWidth="1.5"
        strokeDasharray="3 3"
        opacity={tenseOpacity('gerundio')}
        className="transition-opacity duration-250"
      />
      <path
        d="M 394 92 Q 463 110, 524 94"
        fill="none"
        stroke="var(--color-vice-violet)"
        strokeWidth="1.5"
        strokeDasharray="4 3"
        opacity={tenseOpacity('ir_a')}
        className="transition-opacity duration-250"
      />
      <path
        d="M 594 92 Q 642 62, 686 58"
        fill="none"
        stroke="var(--color-vice-violet)"
        strokeWidth="1.5"
        strokeDasharray="2.5 3.5"
        opacity={tenseOpacity('condicional')}
        className="transition-opacity duration-250"
      />

      {/* Gliding focus halos behind active primary and compare tense nodes */}
      {visibleIds.has(primaryId) && (
        <g
          aria-hidden="true"
          className="pointer-events-none"
          style={{
            transform: `translate(${TENSE_NODE_POS[primaryId].x}px, ${TENSE_NODE_POS[primaryId].y}px)`,
            transition: 'transform 380ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        >
          <circle cx="0" cy="0" r="14" fill={`url(#${gradId})`} fillOpacity="0.18" stroke="var(--color-ink)" strokeWidth="1.5" />
        </g>
      )}
      {compareId && visibleIds.has(compareId) && (
        <g
          aria-hidden="true"
          className="pointer-events-none"
          style={{
            transform: `translate(${TENSE_NODE_POS[compareId].x}px, ${TENSE_NODE_POS[compareId].y}px)`,
            transition: 'transform 380ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        >
          <circle cx="0" cy="0" r="14" fill="var(--color-vice-violet)" fillOpacity="0.16" stroke="var(--color-vice-violet)" strokeWidth="1.5" />
        </g>
      )}

      {/* Interactive clickable tense nodes */}
      {tenses.map((tense) => {
        const pos = TENSE_NODE_POS[tense.id];
        const visible = visibleIds.has(tense.id);
        const isPrimary = visible && tense.id === primaryId;
        const isCompare = visible && tense.id === compareId;
        const active = isPrimary || isCompare;
        const ringColor = isCompare ? 'var(--color-vice-violet)' : isPrimary ? 'var(--color-ink)' : pos.accent;

        return (
          <g
            key={tense.id}
            role="button"
            tabIndex={visible ? 0 : -1}
            aria-disabled={!visible}
            aria-pressed={active}
            aria-label={`${tense.nameEs} (${tense.level})`}
            onClick={() => visible && onSelect(tense.id)}
            onKeyDown={(event) => visible && handleSvgKeyActivate(event, () => onSelect(tense.id))}
            opacity={visible ? 1 : 0.24}
            className={visible ? 'group cursor-pointer focus:outline-none' : 'pointer-events-none'}
          >
            {/* Generous hit target */}
            <circle cx={pos.x} cy={pos.y} r="22" fill="transparent" />

            {pos.stemEndY && (
              <line
                x1={pos.x}
                y1={pos.y + 11}
                x2={pos.x}
                y2={pos.stemEndY}
                stroke={active ? ringColor : 'var(--color-hairline-strong)'}
                strokeWidth="1"
              />
            )}

            {/* Node marker shape */}
            {tense.id === 'imperativo' ? (
              <rect
                x={pos.x - 6}
                y={pos.y - 6}
                width="12"
                height="12"
                rx="2"
                transform={`rotate(45 ${pos.x} ${pos.y})`}
                fill={active ? ringColor : 'var(--color-surface)'}
                stroke={ringColor}
                strokeWidth="2"
              />
            ) : tense.id === 'gerundio' ? (
              <>
                <circle cx={pos.x} cy={pos.y} r="10" fill="none" stroke={ringColor} strokeWidth="1.25" strokeDasharray="4 2.5" opacity="0.7" />
                <circle cx={pos.x} cy={pos.y} r="5.5" fill={active ? ringColor : 'var(--color-surface)'} stroke={ringColor} strokeWidth="2" />
              </>
            ) : tense.id === 'subjuntivo' ? (
              <>
                <circle cx={pos.x} cy={pos.y} r="9.5" fill="none" stroke={ringColor} strokeWidth="1.25" strokeDasharray="2 2.5" />
                <circle cx={pos.x} cy={pos.y} r="4.5" fill={active ? ringColor : 'var(--color-surface)'} stroke={ringColor} strokeWidth="1.8" />
              </>
            ) : (
              <circle
                cx={pos.x}
                cy={pos.y}
                r={isPrimary ? 7.5 : isCompare ? 7 : 5.5}
                fill={active ? ringColor : 'var(--color-surface)'}
                stroke={ringColor}
                strokeWidth="2.2"
              />
            )}

            <text
              x={pos.x}
              y={pos.labelY}
              textAnchor="middle"
              fill={isCompare ? 'var(--color-vice-violet-deep)' : isPrimary ? 'var(--color-ink)' : 'var(--color-ink-muted)'}
              fontSize={active ? '11.5' : '10.5'}
              fontFamily="Space Grotesk, sans-serif"
              fontWeight={active ? '700' : '600'}
              className="transition-colors duration-200 group-hover:fill-vice-pink-deep"
            >
              {tense.shortName}
            </text>
          </g>
        );
      })}

      {/* Gliding Vice and violet underlines beneath active tense labels */}
      {visibleIds.has(primaryId) && (
        <g
          aria-hidden="true"
          className="pointer-events-none"
          style={{
            transform: `translate(${TENSE_NODE_POS[primaryId].x}px, ${TENSE_NODE_POS[primaryId].labelY + 5}px)`,
            transition: 'transform 380ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        >
          <line x1="-18" y1="0" x2="18" y2="0" stroke={`url(#${gradId})`} strokeWidth="2" strokeLinecap="round" />
        </g>
      )}
      {compareId && visibleIds.has(compareId) && (
        <g
          aria-hidden="true"
          className="pointer-events-none"
          style={{
            transform: `translate(${TENSE_NODE_POS[compareId].x}px, ${TENSE_NODE_POS[compareId].labelY + 5}px)`,
            transition: 'transform 380ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        >
          <line x1="-18" y1="0" x2="18" y2="0" stroke="var(--color-vice-violet)" strokeWidth="2" strokeLinecap="round" />
        </g>
      )}
    </svg>
  );
}

// Three minimalist symbolic glyphs differentiating SER (essence), ESTAR (state/pin), and HAY (existence).
export function SerEstarHayDiagram({
  lang,
  activeIdx,
  onHover,
}: {
  lang: UiLang;
  activeIdx: number | null;
  onHover: (idx: number | null) => void;
}) {
  const isEn = lang === 'en';
  const dim = (idx: number) => (activeIdx === null || activeIdx === idx ? 1 : 0.34);

  return (
    <svg
      viewBox="0 0 880 124"
      role="img"
      aria-label="SER / ESTAR / HAY"
      className="h-auto w-full select-none"
      onMouseLeave={() => onHover(null)}
    >
      <line x1="80" y1="54" x2="800" y2="54" stroke="var(--color-hairline)" strokeWidth="1.25" strokeDasharray="4 5" />
      <text x="294" y="58" textAnchor="middle" fill="var(--color-hairline-strong)" fontSize="14" fontFamily="JetBrains Mono, monospace">/</text>
      <text x="586" y="58" textAnchor="middle" fill="var(--color-hairline-strong)" fontSize="14" fontFamily="JetBrains Mono, monospace">/</text>

      {/* SER: fixed anchored diamond */}
      <g className="cursor-pointer transition-opacity duration-250" opacity={dim(0)} onMouseEnter={() => onHover(0)} onClick={() => onHover(activeIdx === 0 ? null : 0)}>
        <rect x="64" y="6" width="168" height="112" fill="transparent" />
        <rect x="118" y="24" width="60" height="60" rx="10" fill="var(--color-vice-orange)" fillOpacity="0.06" stroke="var(--color-vice-orange)" strokeWidth="1.5" strokeDasharray="4 3" />
        <rect x="132" y="38" width="32" height="32" rx="4" transform="rotate(45 148 54)" fill="var(--color-vice-orange)" fillOpacity="0.18" stroke="var(--color-vice-orange)" strokeWidth="2.2" />
        <circle cx="148" cy="54" r="3.5" fill="var(--color-vice-orange)" />
        <text x="148" y="106" textAnchor="middle" fill="var(--color-vice-orange-deep)" fontSize="10" fontFamily="JetBrains Mono, monospace" fontWeight="600" letterSpacing="1.6">
          {isEn ? 'ESSENCE · FIXED' : 'CECHA · STAŁE'}
        </text>
      </g>

      {/* ESTAR: location pin + ripple rings */}
      <g className="cursor-pointer transition-opacity duration-250" opacity={dim(1)} onMouseEnter={() => onHover(1)} onClick={() => onHover(activeIdx === 1 ? null : 1)}>
        <rect x="356" y="6" width="168" height="112" fill="transparent" />
        <ellipse cx="440" cy="76" rx="28" ry="8" fill="none" stroke="var(--color-vice-pink)" strokeWidth="1.4" strokeOpacity="0.45" />
        <ellipse cx="440" cy="76" rx="15" ry="4.5" fill="var(--color-vice-pink)" fillOpacity="0.14" stroke="var(--color-vice-pink)" strokeWidth="1.4" />
        <path d="M 440 20 C 426 20, 417 30, 417 42 C 417 57, 440 74, 440 74 C 440 74, 463 57, 463 42 C 463 30, 454 20, 440 20 Z" fill="var(--color-vice-pink)" fillOpacity="0.14" stroke="var(--color-vice-pink)" strokeWidth="2.2" />
        <circle cx="440" cy="42" r="6" fill="var(--color-surface)" stroke="var(--color-vice-pink)" strokeWidth="2" />
        <text x="440" y="106" textAnchor="middle" fill="var(--color-vice-pink-deep)" fontSize="10" fontFamily="JetBrains Mono, monospace" fontWeight="600" letterSpacing="1.6">
          {isEn ? 'PLACE · MOOD · NOW' : 'MIEJSCE · STAN · CHWILA'}
        </text>
      </g>

      {/* HAY: open field with scattered presence dots */}
      <g className="cursor-pointer transition-opacity duration-250" opacity={dim(2)} onMouseEnter={() => onHover(2)} onClick={() => onHover(activeIdx === 2 ? null : 2)}>
        <rect x="648" y="6" width="168" height="112" fill="transparent" />
        <circle cx="732" cy="54" r="32" fill="var(--color-vice-violet)" fillOpacity="0.06" stroke="var(--color-vice-violet)" strokeWidth="1.6" strokeDasharray="3 4" />
        <circle cx="720" cy="46" r="5.5" fill="var(--color-vice-violet)" />
        <circle cx="745" cy="48" r="4" fill="var(--color-vice-violet)" fillOpacity="0.65" />
        <circle cx="731" cy="66" r="6.5" fill="var(--color-surface)" stroke="var(--color-vice-violet)" strokeWidth="2.2" />
        <text x="732" y="106" textAnchor="middle" fill="var(--color-vice-violet-deep)" fontSize="10" fontFamily="JetBrains Mono, monospace" fontWeight="600" letterSpacing="1.6">
          {isEn ? 'EXISTENCE · UN / MUCHO' : 'ISTNIENIE · UN / MUCHO'}
        </text>
      </g>
    </svg>
  );
}

// Vector diagram contrasting POR (route/cause passing through into the action) with PARA (straight arrow to a target).
export function PorParaDiagram({
  lang,
  activeIdx,
  onHover,
}: {
  lang: UiLang;
  activeIdx: number | null;
  onHover: (idx: number | null) => void;
}) {
  const isEn = lang === 'en';
  const dim = (idx: number) => (activeIdx === null || activeIdx === idx ? 1 : 0.34);

  return (
    <svg
      viewBox="0 0 880 124"
      role="img"
      aria-label="POR / PARA"
      className="h-auto w-full select-none"
      onMouseLeave={() => onHover(null)}
    >
      {/* POR: wavy route passing through a dashed gate */}
      <g className="cursor-pointer transition-opacity duration-250" opacity={dim(0)} onMouseEnter={() => onHover(0)} onClick={() => onHover(activeIdx === 0 ? null : 0)}>
        <rect x="40" y="6" width="380" height="112" fill="transparent" />
        <rect x="208" y="22" width="46" height="68" rx="10" fill="var(--color-vice-orange)" fillOpacity="0.06" stroke="var(--color-vice-orange)" strokeWidth="1.5" strokeDasharray="4 3" />
        <path d="M 76 56 Q 134 26, 192 56 T 308 56 T 404 56" fill="none" stroke="var(--color-vice-orange)" strokeWidth="2.8" strokeLinecap="round" />
        <path d="M 396 49 L 408 56 L 396 63" fill="none" stroke="var(--color-vice-orange)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        <text x="231" y="108" textAnchor="middle" fill="var(--color-vice-orange-deep)" fontSize="10" fontFamily="JetBrains Mono, monospace" fontWeight="600" letterSpacing="1.6">
          {isEn ? 'POR · CAUSE · THROUGH · DURATION' : 'POR · PRZYCZYNA · PRZEZ · CZAS'}
        </text>
      </g>

      {/* Center anchor: ACTION */}
      <g>
        <circle cx="440" cy="56" r="18" fill="var(--color-surface)" stroke="var(--color-ink)" strokeWidth="2" />
        <circle cx="440" cy="56" r="6" fill="var(--color-ink)" />
        <text x="440" y="108" textAnchor="middle" fill="var(--color-ink)" fontSize="9.5" fontFamily="JetBrains Mono, monospace" fontWeight="700" letterSpacing="1.4">
          {isEn ? 'ACTION' : 'AKCJA'}
        </text>
      </g>

      {/* PARA: straight vector into a bullseye target */}
      <g className="cursor-pointer transition-opacity duration-250" opacity={dim(1)} onMouseEnter={() => onHover(1)} onClick={() => onHover(activeIdx === 1 ? null : 1)}>
        <rect x="460" y="6" width="380" height="112" fill="transparent" />
        <line x1="472" y1="56" x2="734" y2="56" stroke="var(--color-vice-violet)" strokeWidth="2.8" strokeLinecap="round" />
        <path d="M 724 49 L 737 56 L 724 63" fill="none" stroke="var(--color-vice-violet)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="766" cy="56" r="26" fill="var(--color-vice-violet)" fillOpacity="0.06" stroke="var(--color-vice-violet)" strokeWidth="1.4" />
        <circle cx="766" cy="56" r="15" fill="var(--color-vice-violet)" fillOpacity="0.12" stroke="var(--color-vice-violet)" strokeWidth="1.8" />
        <circle cx="766" cy="56" r="5" fill="var(--color-vice-violet)" />
        <text x="648" y="108" textAnchor="middle" fill="var(--color-vice-violet-deep)" fontSize="10" fontFamily="JetBrains Mono, monospace" fontWeight="600" letterSpacing="1.6">
          {isEn ? 'PARA · GOAL · RECIPIENT · DEADLINE' : 'PARA · CEL · ODBIORCA · TERMIN'}
        </text>
      </g>
    </svg>
  );
}

// Interactive three-past-tenses blueprint synced with the combined story sentence below it.
export function PastThreeDiagram({
  lang,
  title,
  activeIdx,
  onHover,
}: {
  lang: UiLang;
  title: string;
  activeIdx: number | null;
  onHover: (idx: number | null) => void;
}) {
  const gradId = useId();
  const isEn = lang === 'en';
  const dim = (idx: number) => (activeIdx === null || activeIdx === idx ? 1 : 0.3);

  return (
    <svg
      viewBox="0 0 880 156"
      role="img"
      aria-label={title}
      className="h-auto w-full select-none"
      onMouseLeave={() => onHover(null)}
    >
      <defs>
        <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="var(--color-vice-orange)" />
          <stop offset="52%" stopColor="var(--color-vice-pink)" />
          <stop offset="100%" stopColor="var(--color-vice-violet)" />
        </linearGradient>
      </defs>

      <line x1="28" y1="112" x2="848" y2="112" stroke="var(--color-hairline-strong)" strokeWidth="1.75" />
      {[120, 240, 360, 480, 600, 720].map((tx) => (
        <line key={tx} x1={tx} y1="108" x2={tx} y2="116" stroke="var(--color-hairline-strong)" strokeWidth="1.25" />
      ))}
      <circle cx="834" cy="112" r="5" fill="var(--color-ink)" />
      <text x="834" y="138" textAnchor="middle" fill="var(--color-ink)" fontSize="10.5" fontFamily="JetBrains Mono, monospace" fontWeight="700">
        {isEn ? 'NOW' : 'TERAZ'}
      </text>

      {/* 0: Imperfecto */}
      <g className="cursor-pointer transition-opacity duration-250" opacity={dim(0)} onMouseEnter={() => onHover(0)} onClick={() => onHover(activeIdx === 0 ? null : 0)}>
        <rect x="34" y="8" width="390" height="84" fill="transparent" />
        <path d="M 46 56 Q 98 26, 150 56 T 254 56 T 358 56 T 414 56" fill="none" stroke="var(--color-vice-orange)" strokeWidth="4" strokeLinecap="round" />
        <text x="228" y="24" textAnchor="middle" fill="var(--color-vice-orange-deep)" fontSize="11.5" fontFamily="JetBrains Mono, monospace" fontWeight="600">
          {isEn ? 'IMPERFECTO · background / film' : 'IMPERFECTO · tło / film'}
        </text>
      </g>

      {/* 1: Indefinido */}
      <g className="cursor-pointer transition-opacity duration-250" opacity={dim(1)} onMouseEnter={() => onHover(1)} onClick={() => onHover(activeIdx === 1 ? null : 1)}>
        <rect x="200" y="34" width="120" height="114" fill="transparent" />
        <line x1="258" y1="56" x2="258" y2="112" stroke="var(--color-vice-pink)" strokeWidth="2.5" strokeDasharray="4 4" />
        <circle cx="258" cy="56" r="15" fill="var(--color-vice-pink)" fillOpacity="0.14" />
        <circle cx="258" cy="56" r="8" fill="var(--color-vice-pink)" />
        <text x="258" y="138" textAnchor="middle" fill="var(--color-vice-pink-deep)" fontSize="11.5" fontFamily="JetBrains Mono, monospace" fontWeight="600">
          {isEn ? 'INDEFINIDO · single point' : 'INDEFINIDO · punkt / fakt'}
        </text>
      </g>

      {/* 2: Perfecto */}
      <g className="cursor-pointer transition-opacity duration-250" opacity={dim(2)} onMouseEnter={() => onHover(2)} onClick={() => onHover(activeIdx === 2 ? null : 2)}>
        <rect x="546" y="38" width="286" height="48" rx="14" fill={`url(#${gradId})`} fillOpacity="0.14" stroke="var(--color-vice-violet)" strokeWidth="2" />
        <line x1="832" y1="86" x2="832" y2="112" stroke="var(--color-vice-violet)" strokeWidth="1.5" strokeDasharray="3 3" />
        <text x="689" y="66" textAnchor="middle" fill="var(--color-vice-violet-deep)" fontSize="11.5" fontFamily="JetBrains Mono, monospace" fontWeight="600">
          {isEn ? 'PERFECTO · today / this week' : 'PERFECTO · hoy / esta semana'}
        </text>
      </g>
    </svg>
  );
}

// Live wiring diagram demonstrating that the object (SG/PL) drives the verb ending (-a vs -an) in gustar-type verbs.
export function GustarFlowDiagram({
  lang,
  pronounText,
  verbText,
  objectText,
  isPlural,
}: {
  lang: UiLang;
  pronounText: string;
  verbText: string;
  objectText: string;
  isPlural: boolean;
}) {
  const isEn = lang === 'en';
  const arcColor = isPlural ? 'var(--color-vice-pink)' : 'var(--color-vice-orange)';
  const labelColor = isPlural ? 'var(--color-vice-pink-deep)' : 'var(--color-vice-orange-deep)';

  return (
    <svg
      viewBox="0 0 880 96"
      role="img"
      aria-label={isEn ? 'Gustar agreement diagram' : 'Schemat zgody czasownika gustar'}
      className="hidden h-auto w-full select-none sm:block"
    >
      {/* Left passive link: experiencer -> verb */}
      <line x1="210" y1="68" x2="380" y2="68" stroke="var(--color-hairline-strong)" strokeWidth="1.5" strokeDasharray="4 4" />
      <text x="295" y="60" textAnchor="middle" fill="var(--color-ink-faint)" fontSize="9.5" fontFamily="JetBrains Mono, monospace">
        {isEn ? 'EXPERIENCER' : 'KOMU?'}
      </text>

      {/* Right driving arc: object (subject) -> verb ending */}
      <path d="M 716 50 C 690 12, 480 12, 452 50" fill="none" stroke={arcColor} strokeWidth="2.2" />
      <path d="M 449 39 L 451 52 L 462 46" fill="none" stroke={arcColor} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="520" y="9" width="132" height="22" rx="11" fill="var(--color-surface)" stroke={arcColor} strokeWidth="1.25" />
      <text x="586" y="23.5" textAnchor="middle" fill={labelColor} fontSize="10" fontFamily="JetBrains Mono, monospace" fontWeight="700">
        {isPlural ? 'PL → -n' : isEn ? 'SG → singular' : 'SG → l.poj.'}
      </text>

      {/* Three slot labels aligned on baseline */}
      <text x="150" y="72" textAnchor="middle" fill="var(--color-ink-muted)" fontSize="12" fontFamily="JetBrains Mono, monospace" fontWeight="600">
        {pronounText}
      </text>
      <circle cx="440" cy="68" r="4" fill={arcColor} />
      <text x="440" y="89" textAnchor="middle" fill="var(--color-ink)" fontSize="12" fontFamily="Space Grotesk, sans-serif" fontWeight="700">
        {verbText}
      </text>
      <text x="720" y="72" textAnchor="middle" fill="var(--color-ink)" fontSize="12" fontFamily="Space Grotesk, sans-serif" fontWeight="600">
        {objectText}
      </text>
      <text x="720" y="89" textAnchor="middle" fill={labelColor} fontSize="9" fontFamily="JetBrains Mono, monospace" fontWeight="600" letterSpacing="1.2">
        {isEn ? 'CONTROLS VERB' : 'RZĄDZI FORMĄ'}
      </text>
    </svg>
  );
}

// Overhead architectural connector arcs aligned strictly to 4 equal-width columns (112.5, 337.5, 562.5, 787.5).
export function SyntaxBlueprintSvg({
  mode,
  lang,
}: {
  mode: 'affirmative' | 'negative' | 'question' | 'reflexive';
  lang: UiLang;
}) {
  const isEn = lang === 'en';
  const gradId = useId();

  return (
    <svg viewBox="0 0 900 58" aria-hidden="true" className="hidden h-auto w-full select-none lg:block">
      <defs>
        <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="var(--color-vice-orange)" />
          <stop offset="52%" stopColor="var(--color-vice-pink)" />
          <stop offset="100%" stopColor="var(--color-vice-violet)" />
        </linearGradient>
      </defs>

      {mode === 'affirmative' && (
        <>
          <path d="M 80 46 Q 112.5 18, 145 46" fill="none" stroke="var(--color-hairline-strong)" strokeWidth="1.5" strokeDasharray="3 3" />
          <text x="112.5" y="20" textAnchor="middle" fill="var(--color-ink-faint)" fontSize="9.5" fontFamily="JetBrains Mono, monospace">
            {isEn ? 'USUALLY DROPPED' : 'ZWYKLE POMIJAMY'}
          </text>
          <path d="M 337.5 48 L 337.5 28" stroke={`url(#${gradId})`} strokeWidth="2" />
          <circle cx="337.5" cy="24" r="3.5" fill="var(--color-vice-pink)" />
          <text x="337.5" y="14" textAnchor="middle" fill="var(--color-vice-pink-deep)" fontSize="9.5" fontFamily="JetBrains Mono, monospace" fontWeight="600">
            {isEn ? 'CARRIES PERSON' : 'ZDRADZA OSOBĘ'}
          </text>
        </>
      )}

      {mode === 'negative' && (
        <>
          <path d="M 112.5 50 Q 225 14, 332 48" fill="none" stroke="var(--color-vice-pink)" strokeWidth="2" />
          <path d="M 323 43 L 334 49 L 325 54" fill="none" stroke="var(--color-vice-pink)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          <text x="225" y="22" textAnchor="middle" fill="var(--color-vice-pink-deep)" fontSize="9.5" fontFamily="JetBrains Mono, monospace" fontWeight="600">
            {isEn ? 'RIGHT BEFORE VERB' : 'TUŻ PRZED CZASOWNIKIEM'}
          </text>
          <path d="M 122 50 Q 342 -4, 562 48" fill="none" stroke="var(--color-vice-violet)" strokeWidth="1.4" strokeDasharray="4 4" />
          <text x="458" y="16" textAnchor="middle" fill="var(--color-vice-violet-deep)" fontSize="9.5" fontFamily="JetBrains Mono, monospace">
            {isEn ? 'DOUBLE NEGATIVE' : 'PODWÓJNE PRZECZENIE'}
          </text>
        </>
      )}

      {mode === 'question' && (
        <>
          <path d="M 64 52 Q 450 -4, 836 52" fill="none" stroke="var(--color-hairline-strong)" strokeWidth="1.4" strokeDasharray="4 4" />
          <text x="450" y="14" textAnchor="middle" fill="var(--color-ink-subtle)" fontSize="9.5" fontFamily="JetBrains Mono, monospace">
            {isEn ? '¿ ... ? FRAME' : 'RAMA ¿ ... ?'}
          </text>
          <path d="M 342 50 Q 450 20, 558 50" fill="none" stroke={`url(#${gradId})`} strokeWidth="2" />
          <path d="M 350 43 L 340 50 L 351 54" fill="none" stroke="var(--color-vice-orange)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M 550 43 L 560 50 L 549 54" fill="none" stroke="var(--color-vice-violet)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          <text x="450" y="34" textAnchor="middle" fill="var(--color-vice-pink-deep)" fontSize="9.5" fontFamily="JetBrains Mono, monospace" fontWeight="600">
            {isEn ? 'VERB BEFORE SUBJECT' : 'INWERSJA'}
          </text>
        </>
      )}

      {mode === 'reflexive' && (
        <>
          <path d="M 337.5 50 Q 450 14, 558 48" fill="none" stroke={`url(#${gradId})`} strokeWidth="2.2" />
          <path d="M 549 43 L 560 49 L 551 54" fill="none" stroke="var(--color-vice-violet)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          <text x="450" y="22" textAnchor="middle" fill="var(--color-vice-pink-deep)" fontSize="9.5" fontFamily="JetBrains Mono, monospace" fontWeight="600">
            {isEn ? 'ALWAYS LOCKED BEFORE VERB' : 'WSKAKUJE PRZED CZASOWNIK'}
          </text>
        </>
      )}
    </svg>
  );
}

// Classic minimalist "boot verb" diagram highlighting the four Presente stem-changing persons vs unchanged nosotros/vosotros.
export function BootVerbDiagram({ lang }: { lang: UiLang }) {
  const gradId = useId();
  const isEn = lang === 'en';

  return (
    <svg
      viewBox="0 0 280 198"
      role="img"
      aria-label={isEn ? 'Spanish boot verb diagram for querer' : 'Schemat buta dla czasownika querer'}
      className="h-auto w-full max-w-67.5 select-none"
    >
      <defs>
        <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="var(--color-vice-orange)" />
          <stop offset="55%" stopColor="var(--color-vice-pink)" />
          <stop offset="100%" stopColor="var(--color-vice-violet)" />
        </linearGradient>
      </defs>

      <text x="140" y="16" textAnchor="middle" fill="var(--color-ink-subtle)" fontSize="9.5" fontFamily="JetBrains Mono, monospace" fontWeight="600" letterSpacing="1.6">
        QUERER · e → ie ({isEn ? 'THE BOOT' : 'REGUŁA BUTA'})
      </text>

      {/* Rounded L-shaped boot enclosing yo, tú, él and ellos */}
      <path
        d="M 16 40 Q 16 28, 28 28 L 122 28 Q 134 28, 134 40 L 134 114 Q 134 124, 144 124 L 252 124 Q 264 124, 264 136 L 264 164 Q 264 176, 252 176 L 28 176 Q 16 176, 16 164 Z"
        fill="var(--color-vice-pink)"
        fillOpacity="0.08"
        stroke={`url(#${gradId})`}
        strokeWidth="2"
      />

      {/* Inside boot: shifted stem */}
      {[
        { x: 75, y: 52, p: 'yo', f: 'quiero' },
        { x: 75, y: 100, p: 'tú', f: 'quieres' },
        { x: 75, y: 148, p: 'él / ella', f: 'quiere' },
        { x: 204, y: 148, p: 'ellos', f: 'quieren' },
      ].map((cell) => (
        <g key={cell.p}>
          <text x={cell.x} y={cell.y - 6} textAnchor="middle" fill="var(--color-vice-pink-deep)" fontSize="8.5" fontFamily="JetBrains Mono, monospace" fontWeight="600">
            {cell.p}
          </text>
          <text x={cell.x} y={cell.y + 10} textAnchor="middle" fill="var(--color-ink)" fontSize="13" fontFamily="Space Grotesk, sans-serif" fontWeight="700">
            {cell.f}
          </text>
        </g>
      ))}

      {/* Outside boot: unchanged stem */}
      <rect x="148" y="30" width="114" height="80" rx="12" fill="none" stroke="var(--color-hairline-strong)" strokeWidth="1.25" strokeDasharray="3 3" />
      <text x="205" y="54" textAnchor="middle" fill="var(--color-ink-faint)" fontSize="8.5" fontFamily="JetBrains Mono, monospace">nosotros</text>
      <text x="205" y="69" textAnchor="middle" fill="var(--color-ink-muted)" fontSize="12" fontFamily="Space Grotesk, sans-serif" fontWeight="600">queremos</text>
      <text x="205" y="88" textAnchor="middle" fill="var(--color-ink-faint)" fontSize="8.5" fontFamily="JetBrains Mono, monospace">vosotros</text>
      <text x="205" y="103" textAnchor="middle" fill="var(--color-ink-muted)" fontSize="12" fontFamily="Space Grotesk, sans-serif" fontWeight="600">queréis</text>

      <text x="140" y="193" textAnchor="middle" fill="var(--color-ink-faint)" fontSize="8.5" fontFamily="JetBrains Mono, monospace">
        {isEn ? 'outside the boot = no change' : 'poza butem = bez zmiany'}
      </text>
    </svg>
  );
}

// Compact crossing-arrow diagram illustrating the Subjuntivo vowel swap (-AR -> -e, -ER/-IR -> -a).
export function VowelSwapDiagram() {
  return (
    <svg viewBox="0 0 240 62" role="img" aria-label="-AR to -e, -ER/-IR to -a" className="h-auto w-full max-w-57.5 select-none">
      <text x="28" y="21" textAnchor="middle" fill="var(--color-vice-orange-deep)" fontSize="12" fontFamily="JetBrains Mono, monospace" fontWeight="700">-AR</text>
      <text x="28" y="49" textAnchor="middle" fill="var(--color-vice-violet-deep)" fontSize="11.5" fontFamily="JetBrains Mono, monospace" fontWeight="700">-ER/IR</text>

      <path d="M 64 17 C 110 17, 130 45, 174 45" fill="none" stroke="var(--color-vice-orange)" strokeWidth="2" />
      <path d="M 167 40 L 176 45 L 167 50" fill="none" stroke="var(--color-vice-orange)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />

      <path d="M 64 45 C 110 45, 130 17, 174 17" fill="none" stroke="var(--color-vice-violet)" strokeWidth="2" />
      <path d="M 167 12 L 176 17 L 167 22" fill="none" stroke="var(--color-vice-violet)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />

      <text x="208" y="21" textAnchor="middle" fill="var(--color-ink)" fontSize="12" fontFamily="JetBrains Mono, monospace" fontWeight="700">-a / -an</text>
      <text x="208" y="49" textAnchor="middle" fill="var(--color-ink)" fontSize="12" fontFamily="JetBrains Mono, monospace" fontWeight="700">-e / -en</text>
    </svg>
  );
}
