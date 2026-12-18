import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Compass,
  Layers,
  MessageCircle,
  Sparkles,
  Table2,
} from 'lucide-react';
import { audioPlayback } from '../api/audioPlayback';
import { AudioPlayer } from '../components/AudioPlayer';
import { CollapsibleSection } from '../components/CollapsibleSection';
import {
  BootVerbDiagram,
  GustarFlowDiagram,
  InteractiveTenseAxisSvg,
  PastThreeDiagram,
  PorParaDiagram,
  SerEstarHayDiagram,
  SyntaxBlueprintSvg,
  VowelSwapDiagram,
} from '../components/GuideDiagrams';
import type { NotificationVariant } from '../components/NotificationDock';
import { SmartCheckCard } from '../components/SmartCheckCard';
import { StudioTooltip } from '../components/StudioTooltip';
import {
  COMMON_PAIR_CONTRASTS,
  COMMON_TRAPS,
  CONJUGATION_GROUPS,
  GUSTAR_OBJECTS,
  GUSTAR_PERSONS,
  GUSTAR_VERBS,
  IRREGULAR_SNAPSHOTS,
  PAST_STORY_COMPARISON,
  PERIPHRASIS_CARDS,
  POR_PARA_CONTRASTS,
  POR_PARA_RULES,
  SER_ESTAR_CONTRASTS,
  SER_ESTAR_HAY_RULES,
  STREET_EXPRESSIONS,
  SYNTAX_PATTERNS,
  TENSE_DEFINITIONS,
  TENSE_SCENARIOS,
  pickText,
  type ContrastPair,
  type DecisionRuleItem,
  type TenseDefinition,
  type TenseId,
  type TenseZone,
} from '../data/guideData';
import { useI18n } from '../i18n/I18nContext';

interface GuidePageProps {
  isActive: boolean;
  isOwner: boolean;
  sandboxAvailable: boolean;
  onRefreshAuth: () => Promise<void>;
  onNotify: (message: string, variant?: NotificationVariant) => void;
}

type LevelFilter = 'all' | 'A1' | 'A2';
type CompassTab = 'ser_estar' | 'por_para' | 'past_three' | 'gustar' | 'common_pairs';
type SyntaxModeId = 'affirmative' | 'negative' | 'question' | 'reflexive';
type EndingsView = 'regular' | 'irregular';

const PAST_STORY_CLAUSES = [
  'Mientras llovía mucho, ',
  'entré en un bar pequeño. ',
  'Hoy ya he vuelto allí otra vez.',
] as const;

function padIndex(idx: number) {
  return String(idx + 1).padStart(2, '0');
}

const GLIDE_TRANSITION =
  'transform 400ms cubic-bezier(0.22, 1, 0.36, 1), width 400ms cubic-bezier(0.22, 1, 0.36, 1), height 400ms cubic-bezier(0.22, 1, 0.36, 1)';

// Zero-rerender gliding indicator driven by unscaled offset geometry; snaps on initial mount, resize, or tab reveal and glides strictly on selection changes.
function useGlidingIndicator<K extends string | number>(
  activeKey: K,
  axis: 'horizontal' | 'horizontal-wrap' | 'vertical' | 'box',
  layoutKey: string,
) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const barRef = useRef<HTMLSpanElement | null>(null);
  const itemRefs = useRef<Map<K, HTMLElement>>(new Map());
  const prevKeyRef = useRef<K>(activeKey);
  const prevLayoutRef = useRef<string>(layoutKey);
  const lastBarRef = useRef<HTMLSpanElement | null>(null);
  const lastGeomRef = useRef<{ left: number; top: number; width: number; height: number } | null>(null);
  const positionedRef = useRef(false);

  const registerItem = useCallback(
    (key: K) => (node: HTMLElement | null) => {
      if (node) {
        itemRefs.current.set(key, node);
      } else {
        itemRefs.current.delete(key);
      }
    },
    [],
  );

  const apply = useCallback(
    (allowAnimate: boolean) => {
      const bar = barRef.current;
      const target = itemRefs.current.get(activeKey);
      if (!bar || !target || target.offsetWidth === 0 || target.offsetHeight === 0) {
        return;
      }
      const left = target.offsetLeft;
      const top = target.offsetTop;
      const width = target.offsetWidth;
      const height = target.offsetHeight;

      if (lastBarRef.current !== bar) {
        lastBarRef.current = bar;
        lastGeomRef.current = null;
        positionedRef.current = false;
      }

      const prevGeom = lastGeomRef.current;
      if (
        positionedRef.current &&
        prevGeom &&
        prevGeom.left === left &&
        prevGeom.top === top &&
        prevGeom.width === width &&
        prevGeom.height === height
      ) {
        // Skip redundant ResizeObserver/font ticks so an active CSS glide transition is never cancelled mid-flight.
        return;
      }

      bar.style.transition = allowAnimate && positionedRef.current ? GLIDE_TRANSITION : 'none';
      if (axis === 'horizontal') {
        bar.style.transform = `translate3d(${left}px, 0, 0)`;
        bar.style.width = `${width}px`;
      } else if (axis === 'horizontal-wrap') {
        bar.style.transform = `translate3d(${left}px, ${top + height}px, 0)`;
        bar.style.width = `${width}px`;
      } else if (axis === 'vertical') {
        bar.style.transform = `translate3d(0, ${top}px, 0)`;
        bar.style.height = `${height}px`;
      } else {
        bar.style.transform = `translate3d(${left}px, ${top}px, 0)`;
        bar.style.width = `${width}px`;
        bar.style.height = `${height}px`;
      }
      bar.style.opacity = '1';
      lastGeomRef.current = { left, top, width, height };
      positionedRef.current = true;
    },
    [activeKey, axis],
  );

  const applyRef = useRef(apply);

  useLayoutEffect(() => {
    applyRef.current = apply;
    const layoutChanged = prevLayoutRef.current !== layoutKey;
    const keyChanged = prevKeyRef.current !== activeKey;
    prevLayoutRef.current = layoutKey;
    prevKeyRef.current = activeKey;
    if (layoutChanged) {
      positionedRef.current = false;
      lastGeomRef.current = null;
    }
    apply(keyChanged && !layoutChanged);
  }, [activeKey, layoutKey, apply]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || typeof ResizeObserver === 'undefined') {
      return;
    }
    const observer = new ResizeObserver(() => applyRef.current(false));
    observer.observe(container);
    let cancelled = false;
    void document.fonts?.ready.then(() => {
      if (!cancelled) {
        applyRef.current(false);
      }
    });
    return () => {
      cancelled = true;
      observer.disconnect();
    };
  }, [layoutKey]);

  return { containerRef, barRef, registerItem };
}

function UnderlineTabs<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  scrollable = false,
}: {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (next: T) => void;
  ariaLabel?: string;
  scrollable?: boolean;
}) {
  const layoutKey = options.map((opt) => opt.label).join('|');
  const { containerRef, barRef, registerItem } = useGlidingIndicator(value, 'horizontal', layoutKey);

  return (
    <div
      ref={containerRef}
      role="tablist"
      aria-label={ariaLabel}
      className={`relative inline-flex items-center border-b border-hairline ${
        scrollable ? 'no-scrollbar max-w-full overflow-x-auto' : ''
      }`}
    >
      <span
        ref={barRef}
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 left-0 h-0.5 vice-gradient-bg opacity-0"
      />
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            ref={registerItem(opt.value)}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(opt.value)}
            className={`relative z-10 shrink-0 px-3 py-2 text-xs font-medium whitespace-nowrap transition-colors sm:px-3.5 ${
              active ? 'text-ink' : 'text-ink-faint hover:text-ink-strong'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

function GuideBandHeader({
  num,
  icon,
  eyebrow,
  title,
  subtitle,
  actions,
}: {
  num: string;
  icon: ReactNode;
  eyebrow: string;
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-between gap-5 text-center lg:flex-row lg:items-end lg:text-left">
      <div className="flex items-start gap-4">
        <span
          aria-hidden="true"
          className="hidden select-none pt-0.5 font-display text-5xl leading-none font-bold tracking-[-0.04em] text-ink/8 tabular-nums lg:block"
        >
          {num}
        </span>
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold tracking-[0.18em] uppercase text-ink-subtle">
            <span className="vice-gradient-text lg:hidden">{num}</span>
            <span className="text-hairline-strong lg:hidden">/</span>
            {icon}
            <span>{eyebrow}</span>
          </div>
          <h2 className="font-display text-2xl font-bold tracking-tight text-balance text-ink sm:text-[1.75rem]">
            {title}
          </h2>
          {subtitle && (
            <p className="max-w-2xl text-xs leading-relaxed text-pretty text-ink-muted sm:text-[13.5px]">{subtitle}</p>
          )}
        </div>
      </div>
      {actions && (
        <div className="flex max-w-full shrink-0 flex-wrap items-center justify-center gap-3 lg:justify-end">
          {actions}
        </div>
      )}
    </div>
  );
}

// Borderless hairline-divided horizontal ledger for contrasting Spanish pairs (zero card boxes).
function ContrastLedger({ pairs, heading }: { pairs: readonly ContrastPair[]; heading?: string }) {
  const { lang } = useI18n();
  return (
    <div className="space-y-3">
      {heading && (
        <div className="text-center font-mono text-[10px] font-semibold tracking-[0.16em] uppercase text-ink-subtle md:text-left">
          {heading}
        </div>
      )}
      <div className="divide-y divide-hairline border-y border-hairline">
        {pairs.map((pair) => (
          <div
            key={`${pair.leftEs}-${pair.rightEs}`}
            className="grid gap-3 py-3.5 text-left transition-colors hover:bg-white/65 md:grid-cols-[1fr_auto_1fr] md:items-baseline md:gap-6 md:px-2"
          >
            <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
              <span className="font-mono text-[10px] font-bold tracking-[0.14em] uppercase text-vice-orange-deep">
                {pair.leftLabel}
              </span>
              <span className="font-display text-sm font-bold text-ink sm:text-[15px]">{pair.leftEs}</span>
              <span className="text-xs text-ink-muted">{pickText(pair.leftMeaning, lang)}</span>
            </div>
            <span className="studio-nav-slash hidden h-3.5! md:inline-block" aria-hidden="true" />
            <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5 border-l border-hairline pl-3 md:border-l-0 md:pl-0">
              <span className="font-mono text-[10px] font-bold tracking-[0.14em] uppercase text-vice-violet-deep">
                {pair.rightLabel}
              </span>
              <span className="font-display text-sm font-bold text-ink sm:text-[15px]">{pair.rightEs}</span>
              <span className="text-xs text-ink-muted">{pickText(pair.rightMeaning, lang)}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// Borderless multi-column hairline spread synced interactively with its overhead diagram.
function DecisionSplitSpread({
  rules,
  activeIdx,
  onHover,
  isOwner,
  onNotify,
}: {
  rules: readonly DecisionRuleItem[];
  activeIdx: number | null;
  onHover: (idx: number | null) => void;
  isOwner: boolean;
  onNotify: (message: string, variant?: NotificationVariant) => void;
}) {
  const { lang } = useI18n();
  const isTwo = rules.length === 2;

  return (
    <div
      className={`grid divide-y divide-hairline border-y border-hairline md:divide-x md:divide-y-0 ${
        isTwo ? 'md:grid-cols-2' : 'md:grid-cols-3'
      }`}
      onMouseLeave={() => onHover(null)}
    >
      {rules.map((rule, idx) => {
        const dimmed = activeIdx !== null && activeIdx !== idx;
        const accentColor =
          idx === 0
            ? 'text-vice-orange-deep'
            : idx === 1 && !isTwo
              ? 'text-vice-pink-deep'
              : 'text-vice-violet-deep';
        const barColor =
          idx === 0 ? 'bg-vice-orange' : idx === 1 && !isTwo ? 'bg-vice-pink' : 'bg-vice-violet';

        return (
          <div
            key={rule.tag}
            onMouseEnter={() => onHover(idx)}
            className={`relative flex flex-col justify-between gap-4 py-6 text-left transition-opacity duration-250 md:px-7 md:first:pl-2 md:last:pr-2 ${
              dimmed ? 'opacity-45' : 'opacity-100'
            }`}
          >
            <span
              aria-hidden="true"
              className={`pointer-events-none absolute top-0 left-0 h-0.5 transition-all duration-300 ${
                idx === 0 ? 'md:left-2' : 'md:left-7'
              } ${barColor} ${activeIdx === idx ? 'w-24' : 'w-12 opacity-70'}`}
            />
            <div>
              <div className="flex items-baseline gap-2.5">
                <span className={`font-display text-lg font-bold tracking-tight ${accentColor}`}>{rule.tag}</span>
                <span className="font-mono text-[10px] text-ink-icon">{padIndex(idx)}</span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-pretty text-ink-muted sm:text-[13px]">
                {pickText(rule.useCase, lang)}
              </p>
              <p className="mt-4 font-display text-base font-semibold leading-snug text-ink">{rule.exampleEs}</p>
              <p className="mt-0.5 text-xs italic text-ink-subtle">{pickText(rule.translation, lang)}</p>
            </div>
            <div>
              <AudioPlayer spanishText={rule.exampleEs} isOwner={isOwner} onError={(msg) => onNotify(msg, 'error')} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

// Full-bleed editorial A1-A2 Spanish reference atlas pairing interactive SVG diagrams, hairline spreads, and focused obsidian stages.
export function GuidePage({ isActive, isOwner, sandboxAvailable, onRefreshAuth, onNotify }: GuidePageProps) {
  const { lang, t } = useI18n();

  const [scenarioId, setScenarioId] = useState<string>(TENSE_SCENARIOS[0].id);
  const [levelFilter, setLevelFilter] = useState<LevelFilter>('all');
  const [selectedTenseId, setSelectedTenseId] = useState<TenseId>('indefinido');
  const [compareEnabled, setCompareEnabled] = useState(false);
  const [compareTenseId, setCompareTenseId] = useState<TenseId>('imperfecto');

  const [compassTab, setCompassTab] = useState<CompassTab>('ser_estar');
  const [activeSerIdx, setActiveSerIdx] = useState<number | null>(null);
  const [activePorIdx, setActivePorIdx] = useState<number | null>(null);
  const [activePastIdx, setActivePastIdx] = useState<number | null>(null);

  const [gustarPersonId, setGustarPersonId] = useState<string>('yo');
  const [gustarVerbId, setGustarVerbId] = useState<string>('gustar');
  const [gustarObjectId, setGustarObjectId] = useState<string>('tapas');

  const [syntaxMode, setSyntaxMode] = useState<SyntaxModeId>('affirmative');
  const [endingsView, setEndingsView] = useState<EndingsView>('regular');
  const [conjugationIndex, setConjugationIndex] = useState<number>(0);

  const [periphrasisLevel, setPeriphrasisLevel] = useState<LevelFilter>('all');
  const [selectedPeriphrasisFormula, setSelectedPeriphrasisFormula] = useState<string>(PERIPHRASIS_CARDS[0].formulaEs);

  useEffect(() => {
    if (!isActive) {
      audioPlayback.stop();
    }
  }, [isActive]);

  const visibleTenses = useMemo(
    () => (levelFilter === 'all' ? TENSE_DEFINITIONS : TENSE_DEFINITIONS.filter((item) => item.level === levelFilter)),
    [levelFilter],
  );
  const visibleTenseIds = useMemo(() => new Set(visibleTenses.map((item) => item.id)), [visibleTenses]);
  const effectivePrimary = visibleTenses.find((item) => item.id === selectedTenseId) ?? visibleTenses[0];
  const effectiveCompare =
    visibleTenses.find((item) => item.id === compareTenseId && item.id !== effectivePrimary.id) ??
    visibleTenses.find((item) => item.id !== effectivePrimary.id) ??
    effectivePrimary;
  const activeScenario = TENSE_SCENARIOS.find((item) => item.id === scenarioId) ?? TENSE_SCENARIOS[0];
  const activeSyntax = SYNTAX_PATTERNS.find((item) => item.id === syntaxMode) ?? SYNTAX_PATTERNS[0];
  const activeConjugation = CONJUGATION_GROUPS[conjugationIndex] ?? CONJUGATION_GROUPS[0];

  const visiblePeriphrases = useMemo(
    () => (periphrasisLevel === 'all' ? PERIPHRASIS_CARDS : PERIPHRASIS_CARDS.filter((c) => c.level === periphrasisLevel)),
    [periphrasisLevel],
  );
  const activePeriphrasisIdx = Math.max(
    0,
    visiblePeriphrases.findIndex((item) => item.formulaEs === selectedPeriphrasisFormula),
  );
  const activePeriphrasis = visiblePeriphrases[activePeriphrasisIdx] ?? visiblePeriphrases[0];

  const gustarPerson = GUSTAR_PERSONS.find((p) => p.id === gustarPersonId) ?? GUSTAR_PERSONS[0];
  const gustarVerb = GUSTAR_VERBS.find((v) => v.id === gustarVerbId) ?? GUSTAR_VERBS[0];
  const gustarObject = GUSTAR_OBJECTS.find((o) => o.id === gustarObjectId) ?? GUSTAR_OBJECTS[0];
  const gustarConjugated = gustarObject.isPlural ? gustarVerb.plural : gustarVerb.singular;
  const gustarSentenceEs = `${gustarPerson.emphasis} ${gustarPerson.pronoun} ${gustarConjugated} ${gustarObject.textEs}.`;

  const levelOptions: readonly { value: LevelFilter; label: string }[] = [
    { value: 'all', label: t.guide.levelAll },
    { value: 'A1', label: 'A1' },
    { value: 'A2', label: 'A2' },
  ];

  const mobileZones = useMemo(() => {
    const ordered: readonly { zone: TenseZone; label: string; dot: string }[] = [
      { zone: 'past', label: t.guide.zonePast, dot: 'bg-vice-orange' },
      { zone: 'present', label: t.guide.zonePresent, dot: 'bg-vice-pink' },
      { zone: 'future', label: t.guide.zoneFuture, dot: 'bg-vice-violet' },
      { zone: 'mood', label: t.guide.zoneMood, dot: 'bg-ink' },
    ];
    return ordered
      .map((entry) => ({ ...entry, items: visibleTenses.filter((tense) => tense.zone === entry.zone) }))
      .filter((entry) => entry.items.length > 0);
  }, [visibleTenses, t.guide.zoneFuture, t.guide.zoneMood, t.guide.zonePast, t.guide.zonePresent]);

  const showCompare = compareEnabled && visibleTenses.length > 1;
  const formulaParts = activePeriphrasis.formulaEs.split('+').map((part) => part.trim());

  const scenarioInd = useGlidingIndicator(activeScenario.id, 'horizontal-wrap', `${lang}-${isActive}`);
  const compareInd = useGlidingIndicator(effectiveCompare.id, 'box', `${levelFilter}-${effectivePrimary.id}-${showCompare}`);
  const gustarPersonInd = useGlidingIndicator(gustarPerson.id, 'box', `${lang}-${compassTab}`);
  const gustarVerbInd = useGlidingIndicator(gustarVerb.id, 'vertical', `${lang}-${compassTab}`);
  const gustarObjectInd = useGlidingIndicator(gustarObject.id, 'vertical', `${lang}-${compassTab}`);
  const conjugationInd = useGlidingIndicator(conjugationIndex, 'vertical', `${lang}-${endingsView}`);
  const periphrasisInd = useGlidingIndicator(activePeriphrasis.formulaEs, 'vertical', `${lang}-${periphrasisLevel}`);

  const jumpLinks = [
    { id: 'guide-timeline', num: '01', label: t.guide.jumpTimeline },
    { id: 'guide-compasses', num: '02', label: t.guide.jumpCompasses },
    { id: 'guide-traps', num: '03', label: t.guide.jumpTraps },
    { id: 'guide-syntax', num: '04', label: t.guide.jumpSyntax },
    { id: 'guide-endings', num: '05', label: t.guide.jumpEndings },
    { id: 'guide-periphrases', num: '06', label: t.guide.jumpPeriphrases },
  ] as const;

  const scrollToSection = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const stepPeriphrasis = (delta: -1 | 1) => {
    const nextIdx = (activePeriphrasisIdx + delta + visiblePeriphrases.length) % visiblePeriphrases.length;
    setSelectedPeriphrasisFormula(visiblePeriphrases[nextIdx].formulaEs);
  };

  const renderTenseCompareColumn = (tense: TenseDefinition, secondary: boolean) => {
    const line = activeScenario.lines[tense.id];
    return (
      <div
        key={`${tense.id}-${activeScenario.id}-${secondary ? 'b' : 'a'}`}
        className={`studio-enter flex flex-col justify-between gap-5 py-6 text-left ${
          secondary ? 'lg:pl-9' : 'lg:pr-9'
        }`}
      >
        <div className="space-y-4">
          <div>
            <div className="flex items-center gap-2.5">
              <span className={`h-2 w-2 rounded-full ${secondary ? 'bg-vice-violet' : 'bg-ink'}`} aria-hidden="true" />
              <h3 className="font-display text-lg font-bold text-ink">{tense.nameEs}</h3>
              <span className="font-mono text-[10px] font-semibold tracking-wider text-vice-pink-deep">
                {tense.level}
              </span>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-pretty text-ink-muted">{pickText(tense.whenToUse, lang)}</p>
          </div>

          <div className="space-y-1.5">
            <p className="font-display text-xl leading-snug font-bold tracking-[-0.015em] text-ink sm:text-2xl">
              <span>{line.before}</span>
              <span className="vice-gradient-text">{line.highlight}</span>
              <span>{line.after}</span>
            </p>
            <p className="text-xs italic text-ink-muted sm:text-[13px]">{pickText(line.translation, lang)}</p>
            <div className="pt-2">
              <AudioPlayer spanishText={line.fullEs} isOwner={isOwner} onError={(msg) => onNotify(msg, 'error')} />
            </div>
          </div>
        </div>

        <div className="space-y-1.5 border-t border-hairline/80 pt-3.5 text-xs">
          <div className="flex flex-wrap items-baseline gap-x-2">
            <span className="font-mono text-[9.5px] font-semibold tracking-[0.14em] uppercase text-ink-subtle">
              {t.guide.formulaLabel}:
            </span>
            <span className="font-mono font-semibold text-ink">{tense.formula}</span>
          </div>
          <div className="flex flex-wrap items-baseline gap-x-2">
            <span className="font-mono text-[9.5px] font-semibold tracking-[0.14em] uppercase text-ink-subtle">
              {t.guide.markersLabel}:
            </span>
            <span className="font-mono text-[11px] text-ink-muted">{tense.markers.join(' · ')}</span>
          </div>
        </div>
      </div>
    );
  };

  const primaryLine = activeScenario.lines[effectivePrimary.id];

  return (
    <div className="w-full">
      {/* Open-canvas Hero: header, quick-jump slash bar, and obsidian GPU Vice-rimmed AI checker */}
      <section className="mx-auto w-full max-w-6xl space-y-8 px-3.5 pt-6 pb-12 sm:space-y-10 sm:px-6 sm:pt-10 sm:pb-16">
        <header className="flex flex-col items-center justify-between gap-4 border-b border-hairline pb-5 text-center md:flex-row md:items-end md:text-left">
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-2 font-mono text-[10px] font-semibold tracking-[0.18em] uppercase text-ink-subtle sm:text-[11px]">
              <span className="h-1.5 w-1.5 rounded-full vice-gradient-bg" aria-hidden="true" />
              <span>{t.guide.eyebrow}</span>
            </span>
            <h1 className="font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">{t.guide.title}</h1>
          </div>

          <nav
            aria-label={t.guide.jumpAria}
            className="no-scrollbar flex max-w-full items-center gap-y-1 overflow-x-auto pb-0.5 font-mono text-[10.5px] font-medium tracking-[0.12em] uppercase text-ink-muted"
          >
            {jumpLinks.map((link, idx) => (
              <Fragment key={link.id}>
                {idx > 0 && <span className="studio-nav-slash mx-2.5 h-3! shrink-0" aria-hidden="true" />}
                <button
                  type="button"
                  onClick={() => scrollToSection(link.id)}
                  className="group shrink-0 whitespace-nowrap py-1 transition-colors hover:text-vice-pink"
                >
                  <span className="mr-1 hidden text-ink-icon transition-colors group-hover:text-vice-pink sm:inline">
                    {link.num}
                  </span>
                  {link.label}
                </button>
              </Fragment>
            ))}
          </nav>
        </header>

        <SmartCheckCard
          isOwner={isOwner}
          sandboxAvailable={sandboxAvailable}
          onRefreshAuth={onRefreshAuth}
          onNotify={onNotify}
        />
      </section>

      {/* 01 / Interactive Blueprint Tense Timeline */}
      <section id="guide-timeline" className="scroll-mt-24 md:scroll-mt-16 border-t border-hairline bg-white/92 py-12 sm:py-16">
        <div className="mx-auto w-full max-w-6xl space-y-7 px-3.5 sm:px-6">
          <GuideBandHeader
            num="01"
            icon={<Clock3 className="h-3.5 w-3.5 text-vice-orange" aria-hidden="true" />}
            eyebrow={t.guide.timelineEyebrow}
            title={t.guide.timelineTitle}
            subtitle={t.guide.timelineSubtitle}
            actions={
              <>
                <UnderlineTabs options={levelOptions} value={levelFilter} onChange={setLevelFilter} />
                <StudioTooltip content={t.tooltips.tenseCompareBody}>
                  <button
                    type="button"
                    onClick={() => setCompareEnabled((prev) => !prev)}
                    aria-pressed={compareEnabled}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs ${
                      compareEnabled ? 'studio-btn-primary' : 'studio-btn-secondary'
                    }`}
                  >
                    <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{compareEnabled ? t.guide.compareToggleOn : t.guide.compareToggleOff}</span>
                  </button>
                </StudioTooltip>
              </>
            }
          />

          {/* Slash-separated inline scenario switcher */}
          <div
            ref={scenarioInd.containerRef}
            className="relative flex flex-wrap items-center justify-center gap-x-4 gap-y-2 sm:gap-x-0 lg:justify-start"
          >
            <span
              ref={scenarioInd.barRef}
              aria-hidden="true"
              className="pointer-events-none absolute top-0 left-0 h-[1.5px] vice-gradient-bg opacity-0"
            />
            <span className="mb-0.5 w-full text-center font-mono text-[10px] font-semibold tracking-[0.16em] uppercase text-ink-subtle lg:mr-3 lg:mb-0 lg:w-auto lg:text-left">
              {t.guide.scenarioLabel}:
            </span>
            {TENSE_SCENARIOS.map((scenario, idx) => {
              const active = scenario.id === activeScenario.id;
              return (
                <Fragment key={scenario.id}>
                  {idx > 0 && <span className="studio-nav-slash mx-3 hidden h-3! sm:inline-block" aria-hidden="true" />}
                  <button
                    ref={scenarioInd.registerItem(scenario.id)}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setScenarioId(scenario.id)}
                    className={`relative z-10 py-0.5 text-xs transition-colors sm:text-[13px] ${
                      active ? 'font-semibold text-ink' : 'font-medium text-ink-faint hover:text-ink-strong'
                    }`}
                  >
                    {pickText(scenario.label, lang)}
                  </button>
                </Fragment>
              );
            })}
          </div>

          {/* Desktop/tablet: bespoke interactive SVG blueprint axis */}
          <div className="hidden md:block">
            <InteractiveTenseAxisSvg
              tenses={TENSE_DEFINITIONS}
              visibleIds={visibleTenseIds}
              primaryId={effectivePrimary.id}
              compareId={showCompare ? effectiveCompare.id : null}
              lang={lang}
              onSelect={setSelectedTenseId}
            />
          </div>

          {/* Mobile: centered compact grouped zone selector strip */}
          <div className="space-y-4 border-t border-hairline pt-4 text-center md:hidden">
            {mobileZones.map(({ zone, label, dot, items }) => (
              <div key={zone} className="flex flex-col items-center space-y-2">
                <div className="inline-flex items-center gap-1.5 font-mono text-[9.5px] font-semibold tracking-[0.14em] uppercase text-ink-subtle">
                  <span className={`h-1.5 w-1.5 rounded-full ${dot}`} aria-hidden="true" />
                  <span>{label}</span>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-1.5">
                  {items.map((tense) => {
                    const isPrimary = tense.id === effectivePrimary.id;
                    const isSecond = showCompare && tense.id === effectiveCompare.id;
                    return (
                      <button
                        key={tense.id}
                        type="button"
                        aria-pressed={isPrimary || isSecond}
                        onClick={() => setSelectedTenseId(tense.id)}
                        className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                          isPrimary
                            ? 'border-ink bg-ink text-white'
                            : isSecond
                              ? 'border-vice-violet/60 bg-vice-violet/10 text-vice-violet-deep'
                              : 'border-hairline bg-canvas text-ink-strong'
                        }`}
                      >
                        <span>{tense.shortName}</span>
                        <span className={`font-mono text-[9px] ${isPrimary ? 'text-zinc-300' : 'text-ink-faint'}`}>
                          {tense.level}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          {/* Secondary compare tense picker */}
          <CollapsibleSection isOpen={showCompare}>
            <div
              ref={compareInd.containerRef}
              className="relative flex flex-wrap items-center justify-center gap-x-1 gap-y-1.5 border-y border-vice-violet/25 bg-vice-violet/[0.035] px-3 py-2.5 lg:justify-start"
            >
              <span
                ref={compareInd.barRef}
                aria-hidden="true"
                className="pointer-events-none absolute top-0 left-0 z-0 rounded-md bg-vice-violet opacity-0"
              />
              <span className="relative z-10 mb-0.5 w-full text-center font-mono text-[10px] font-semibold tracking-[0.14em] uppercase text-vice-violet-deep lg:mr-2 lg:mb-0 lg:w-auto lg:text-left">
                {t.guide.compareSecondLabel}:
              </span>
              {visibleTenses
                .filter((item) => item.id !== effectivePrimary.id)
                .map((item) => {
                  const active = item.id === effectiveCompare.id;
                  return (
                    <button
                      key={item.id}
                      ref={compareInd.registerItem(item.id)}
                      type="button"
                      data-surface={active ? 'dark' : undefined}
                      aria-pressed={active}
                      onClick={() => setCompareTenseId(item.id)}
                      className={`relative z-10 rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                        active ? 'text-white' : 'text-ink-muted hover:bg-white/75 hover:text-ink'
                      }`}
                    >
                      {item.shortName}
                    </button>
                  );
                })}
            </div>
          </CollapsibleSection>

          {/* Open typographic spotlight (single) or crisp hairline 2-column comparison spread */}
          {showCompare ? (
            <div
              key="compare"
              className="studio-enter grid divide-y divide-hairline border-y border-hairline lg:grid-cols-2 lg:divide-x lg:divide-y-0"
            >
              {renderTenseCompareColumn(effectivePrimary, false)}
              {renderTenseCompareColumn(effectiveCompare, true)}
            </div>
          ) : (
            <div
              key={`${effectivePrimary.id}-${activeScenario.id}`}
              className="studio-enter grid gap-7 border-y border-hairline py-7 text-left lg:grid-cols-[minmax(0,1.45fr)_minmax(0,0.55fr)] lg:gap-12 lg:py-9"
            >
              <div className="space-y-4">
                <div>
                  <div className="flex items-center gap-2.5">
                    <h3 className="font-display text-lg font-bold text-ink sm:text-xl">{effectivePrimary.nameEs}</h3>
                    <span className="rounded bg-vice-pink/10 px-1.5 py-0.5 font-mono text-[9.5px] font-semibold tracking-wider text-vice-pink-deep">
                      {effectivePrimary.level}
                    </span>
                  </div>
                  <p className="mt-1 max-w-2xl text-xs leading-relaxed text-pretty text-ink-muted sm:text-[13.5px]">
                    {pickText(effectivePrimary.whenToUse, lang)}
                  </p>
                </div>

                <div className="space-y-1.5 pt-1">
                  <p className="font-display text-2xl leading-[1.2] font-bold tracking-[-0.02em] text-ink sm:text-3xl lg:text-[2.15rem]">
                    <span>{primaryLine.before}</span>
                    <span className="vice-gradient-text">{primaryLine.highlight}</span>
                    <span>{primaryLine.after}</span>
                  </p>
                  <p className="text-sm italic text-ink-muted">{pickText(primaryLine.translation, lang)}</p>
                  <div className="pt-2.5">
                    <AudioPlayer
                      spanishText={primaryLine.fullEs}
                      isOwner={isOwner}
                      onError={(msg) => onNotify(msg, 'error')}
                    />
                  </div>
                </div>
              </div>

              <aside className="flex flex-col justify-center gap-5 border-t border-hairline pt-5 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-9">
                <div>
                  <div className="font-mono text-[9.5px] font-semibold tracking-[0.16em] uppercase text-ink-subtle">
                    {t.guide.formulaLabel}
                  </div>
                  <div className="mt-1 font-mono text-sm font-semibold text-ink">{effectivePrimary.formula}</div>
                </div>
                <div className="border-t border-hairline/80 pt-4">
                  <div className="font-mono text-[9.5px] font-semibold tracking-[0.16em] uppercase text-ink-subtle">
                    {t.guide.markersLabel}
                  </div>
                  <p className="mt-1.5 font-mono text-xs leading-relaxed text-ink-strong">
                    {effectivePrimary.markers.join(' · ')}
                  </p>
                </div>
              </aside>
            </div>
          )}
        </div>
      </section>

      {/* 02 / Five Decision Compasses with interactive blueprint diagrams */}
      <section id="guide-compasses" className="scroll-mt-24 md:scroll-mt-16 border-t border-hairline bg-canvas/84 py-12 sm:py-16">
        <div className="mx-auto w-full max-w-6xl space-y-7 px-3.5 sm:px-6">
          <GuideBandHeader
            num="02"
            icon={<Compass className="h-3.5 w-3.5 text-vice-pink" aria-hidden="true" />}
            eyebrow={t.guide.compassEyebrow}
            title={t.guide.compassTitle}
            subtitle={t.guide.compassSubtitle}
            actions={
              <UnderlineTabs
                scrollable
                value={compassTab}
                onChange={setCompassTab}
                options={[
                  { value: 'ser_estar', label: t.guide.tabSerEstar },
                  { value: 'por_para', label: t.guide.tabPorPara },
                  { value: 'past_three', label: t.guide.tabPastThree },
                  { value: 'gustar', label: t.guide.tabGustar },
                  { value: 'common_pairs', label: t.guide.tabCommonPairs },
                ]}
              />
            }
          />

          <div key={compassTab} className="studio-enter">
            {compassTab === 'ser_estar' && (
              <div className="space-y-6">
                <div className="mx-auto hidden max-w-4xl md:block">
                  <SerEstarHayDiagram lang={lang} activeIdx={activeSerIdx} onHover={setActiveSerIdx} />
                </div>
                <DecisionSplitSpread
                  rules={SER_ESTAR_HAY_RULES}
                  activeIdx={activeSerIdx}
                  onHover={setActiveSerIdx}
                  isOwner={isOwner}
                  onNotify={onNotify}
                />
                <ContrastLedger pairs={SER_ESTAR_CONTRASTS} heading={t.guide.contrastsHeading} />
              </div>
            )}

            {compassTab === 'por_para' && (
              <div className="space-y-6">
                <div className="mx-auto hidden max-w-4xl md:block">
                  <PorParaDiagram lang={lang} activeIdx={activePorIdx} onHover={setActivePorIdx} />
                </div>
                <DecisionSplitSpread
                  rules={POR_PARA_RULES}
                  activeIdx={activePorIdx}
                  onHover={setActivePorIdx}
                  isOwner={isOwner}
                  onNotify={onNotify}
                />
                <ContrastLedger pairs={POR_PARA_CONTRASTS} heading={t.guide.contrastsHeading} />
              </div>
            )}

            {compassTab === 'common_pairs' && <ContrastLedger pairs={COMMON_PAIR_CONTRASTS} />}

            {compassTab === 'past_three' && (
              <div className="space-y-6">
                <div className="mx-auto hidden max-w-4xl md:block">
                  <PastThreeDiagram
                    lang={lang}
                    title={pickText(PAST_STORY_COMPARISON.title, lang)}
                    activeIdx={activePastIdx}
                    onHover={setActivePastIdx}
                  />
                </div>

                <div
                  className="grid divide-y divide-hairline border-y border-hairline md:grid-cols-3 md:divide-x md:divide-y-0"
                  onMouseLeave={() => setActivePastIdx(null)}
                >
                  {PAST_STORY_COMPARISON.segments.map((seg, idx) => {
                    const dimmed = activePastIdx !== null && activePastIdx !== idx;
                    const accent =
                      idx === 0
                        ? 'text-vice-orange-deep'
                        : idx === 1
                          ? 'text-vice-pink-deep'
                          : 'text-vice-violet-deep';
                    return (
                      <div
                        key={seg.tense}
                        onMouseEnter={() => setActivePastIdx(idx)}
                        className={`py-4 text-left transition-opacity duration-250 md:px-6 md:first:pl-1 md:last:pr-1 ${
                          dimmed ? 'opacity-40' : 'opacity-100'
                        }`}
                      >
                        <span className={`font-mono text-[10px] font-bold tracking-[0.14em] uppercase ${accent}`}>
                          {seg.tense}
                        </span>
                        <p className="mt-1 font-display text-base font-bold text-ink">{seg.phraseEs}</p>
                        <p className="mt-0.5 text-xs text-ink-muted">{pickText(seg.role, lang)}</p>
                      </div>
                    );
                  })}
                </div>

                <div className="flex flex-col items-start justify-between gap-4 pt-1 text-left sm:flex-row sm:items-center">
                  <div className="space-y-1">
                    <p className="font-display text-lg leading-snug font-bold text-ink sm:text-2xl">
                      {PAST_STORY_CLAUSES.map((clause, idx) => {
                        const isLit = activePastIdx === idx;
                        const isDim = activePastIdx !== null && activePastIdx !== idx;
                        const litColor =
                          idx === 0
                            ? 'text-vice-orange-deep'
                            : idx === 1
                              ? 'text-vice-pink-deep'
                              : 'text-vice-violet-deep';
                        return (
                          <span
                            key={clause}
                            className={`transition-colors duration-250 ${
                              isLit ? litColor : isDim ? 'text-ink-icon' : 'text-ink'
                            }`}
                          >
                            {clause}
                          </span>
                        );
                      })}
                    </p>
                    <p className="text-xs italic text-ink-muted sm:text-[13px]">
                      {pickText(PAST_STORY_COMPARISON.translation, lang)}
                    </p>
                  </div>
                  <div className="shrink-0">
                    <AudioPlayer
                      spanishText={PAST_STORY_COMPARISON.storyEs}
                      isOwner={isOwner}
                      onError={(msg) => onNotify(msg, 'error')}
                    />
                  </div>
                </div>
              </div>
            )}

            {compassTab === 'gustar' && (
              <div className="space-y-6">
                <div className="grid gap-8 border-t border-hairline pt-6 md:grid-cols-3 md:gap-0 md:divide-x md:divide-hairline">
                  <div className="space-y-3 md:pr-7">
                    <div className="font-mono text-[10px] font-semibold tracking-[0.14em] uppercase text-ink-subtle">
                      01 · {t.guide.gustarPersonLabel}
                    </div>
                    <div ref={gustarPersonInd.containerRef} className="relative grid grid-cols-2 gap-1.5">
                      <span
                        ref={gustarPersonInd.barRef}
                        aria-hidden="true"
                        className="pointer-events-none absolute top-0 left-0 z-0 bg-ink opacity-0"
                      >
                        <span className="absolute inset-x-0 bottom-0 h-0.5 vice-gradient-bg" />
                      </span>
                      {GUSTAR_PERSONS.map((person) => {
                        const active = person.id === gustarPerson.id;
                        return (
                          <button
                            key={person.id}
                            ref={gustarPersonInd.registerItem(person.id)}
                            type="button"
                            data-surface={active ? 'dark' : undefined}
                            aria-pressed={active}
                            onClick={() => setGustarPersonId(person.id)}
                            className={`relative z-10 flex items-baseline justify-between border-b px-2 py-2 text-left text-xs transition-colors ${
                              active
                                ? 'border-transparent font-semibold text-white'
                                : 'border-hairline text-ink-strong hover:bg-white/85'
                            }`}
                          >
                            <span className="font-mono font-bold">{person.pronoun}</span>
                            <span className={`text-[10.5px] ${active ? 'text-zinc-300' : 'text-ink-subtle'}`}>
                              {pickText(person.label, lang)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-3 md:px-7">
                    <div className="font-mono text-[10px] font-semibold tracking-[0.14em] uppercase text-ink-subtle">
                      02 · {t.guide.gustarVerbLabel}
                    </div>
                    <div
                      ref={gustarVerbInd.containerRef}
                      className="relative divide-y divide-hairline border-y border-hairline"
                    >
                      <span
                        ref={gustarVerbInd.barRef}
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-0 top-0 z-0 border-b-0! bg-ink opacity-0"
                      >
                        <span className="absolute inset-y-0 left-0 w-0.5 vice-gradient-bg" />
                      </span>
                      {GUSTAR_VERBS.map((verb) => {
                        const active = verb.id === gustarVerb.id;
                        return (
                          <button
                            key={verb.id}
                            ref={gustarVerbInd.registerItem(verb.id)}
                            type="button"
                            data-surface={active ? 'dark' : undefined}
                            aria-pressed={active}
                            onClick={() => setGustarVerbId(verb.id)}
                            className={`relative z-10 flex w-full items-center justify-between px-3 py-2 text-xs transition-colors ${
                              active ? 'font-semibold text-white' : 'text-ink-strong hover:bg-white/85'
                            }`}
                          >
                            <span>
                              {verb.singular} / {verb.plural}
                            </span>
                            <span className={active ? 'text-zinc-300' : 'text-ink-subtle'}>
                              {pickText(verb.meaning, lang)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-3 md:pl-7">
                    <div className="font-mono text-[10px] font-semibold tracking-[0.14em] uppercase text-ink-subtle">
                      03 · {t.guide.gustarObjectLabel}
                    </div>
                    <div
                      ref={gustarObjectInd.containerRef}
                      className="relative divide-y divide-hairline border-y border-hairline"
                    >
                      <span
                        ref={gustarObjectInd.barRef}
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-0 top-0 z-0 border-b-0! bg-ink opacity-0"
                      >
                        <span className="absolute inset-y-0 left-0 w-0.5 vice-gradient-bg" />
                      </span>
                      {GUSTAR_OBJECTS.map((obj) => {
                        const active = obj.id === gustarObject.id;
                        return (
                          <button
                            key={obj.id}
                            ref={gustarObjectInd.registerItem(obj.id)}
                            type="button"
                            data-surface={active ? 'dark' : undefined}
                            aria-pressed={active}
                            onClick={() => setGustarObjectId(obj.id)}
                            className={`relative z-10 flex w-full items-center justify-between px-3 py-2 text-xs transition-colors ${
                              active ? 'font-semibold text-white' : 'text-ink-strong hover:bg-white/85'
                            }`}
                          >
                            <span>{obj.textEs}</span>
                            <span className={`font-mono text-[10px] ${active ? 'text-zinc-300' : 'text-ink-subtle'}`}>
                              {obj.isPlural ? 'PL (-n)' : 'SG'}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div className="mx-auto hidden max-w-4xl pt-1 md:block">
                  <GustarFlowDiagram
                    lang={lang}
                    pronounText={`${gustarPerson.emphasis} ${gustarPerson.pronoun}`}
                    verbText={gustarConjugated}
                    objectText={gustarObject.textEs}
                    isPlural={gustarObject.isPlural}
                  />
                </div>

                <div
                  data-surface="dark"
                  className="home-dark-atmosphere flex flex-col items-start justify-between gap-4 rounded-2xl border border-white/10 px-5 py-5 text-white shadow-[0_24px_56px_-30px_rgba(0,0,0,0.8)] sm:flex-row sm:items-center sm:px-8 sm:py-6"
                >
                  <div className="space-y-1">
                    <span className="font-mono text-[9.5px] font-semibold tracking-[0.16em] uppercase text-zinc-400">
                      {t.guide.gustarResultLabel}
                    </span>
                    <p className="font-display text-lg font-bold sm:text-2xl">
                      <span className="text-zinc-400">{gustarPerson.emphasis} </span>
                      <span className="text-vice-orange">{gustarPerson.pronoun} </span>
                      <span className="vice-gradient-text-flow">{gustarConjugated} </span>
                      <span>{gustarObject.textEs}.</span>
                    </p>
                    <p className="text-xs leading-relaxed text-zinc-300">{t.guide.gustarRuleHint}</p>
                  </div>
                  <div className="shrink-0">
                    <AudioPlayer
                      spanishText={gustarSentenceEs}
                      isOwner={isOwner}
                      onError={(msg) => onNotify(msg, 'error')}
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 03 / Ten Classic Traps — full-bleed obsidian editorial dossier */}
      <section
        id="guide-traps"
        data-surface="dark"
        className="home-dark-atmosphere relative scroll-mt-24 md:scroll-mt-16 border-y border-white/10 py-14 text-white sm:py-20"
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-0 left-1/2 h-px w-64 -translate-x-1/2 bg-linear-to-r from-transparent via-vice-pink/55 to-transparent"
        />
        <div className="mx-auto grid w-full max-w-6xl gap-10 px-3.5 sm:px-6 lg:grid-cols-[minmax(0,0.38fr)_minmax(0,1fr)] lg:gap-14">
          <div className="flex flex-col items-center text-center lg:sticky lg:top-24 lg:self-start lg:items-start lg:text-left">
            <span
              aria-hidden="true"
              className="select-none font-display text-6xl leading-none font-bold tracking-tighter text-white/10 sm:text-7xl"
            >
              03
            </span>
            <div className="mt-3 inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold tracking-[0.18em] uppercase text-zinc-400">
              <AlertTriangle className="h-3.5 w-3.5 text-vice-orange" aria-hidden="true" />
              <span>{t.guide.trapsEyebrow}</span>
            </div>
            <h2 className="mt-1.5 font-display text-2xl font-bold tracking-tight text-balance text-white sm:text-[1.75rem]">
              {t.guide.trapsTitle}
            </h2>
            <p className="mt-2.5 max-w-md text-xs leading-relaxed text-pretty text-zinc-300 sm:text-[13.5px]">
              {t.guide.trapsSubtitle}
            </p>
            <div className="mt-5 inline-flex items-center gap-2.5 font-mono text-[10.5px] tracking-[0.14em] uppercase text-zinc-400">
              <span className="text-white">{COMMON_TRAPS.length}</span>
              <span className="text-white/25">/</span>
              <span>A1-A2</span>
            </div>
          </div>

          <div className="divide-y divide-white/10 border-y border-white/14">
            {COMMON_TRAPS.map((trap, idx) => (
              <article
                key={trap.rightEs}
                className="flex items-start justify-between gap-4 py-4.5 text-left sm:py-5"
              >
                <span className="hidden pt-1 font-mono text-[11px] tabular-nums text-zinc-500 sm:inline">
                  {padIndex(idx)}
                </span>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm sm:text-[15px]">
                    <span className="text-vice-pink/90 line-through decoration-vice-pink/60">{trap.wrongEs}</span>
                    <ArrowRight className="h-3.5 w-3.5 shrink-0 text-zinc-500" aria-hidden="true" />
                    <span className="font-display font-bold text-white">{trap.rightEs}</span>
                    <span className="font-mono text-[9.5px] font-semibold tracking-wider text-zinc-400">
                      {trap.level}
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed text-pretty text-zinc-300">{pickText(trap.why, lang)}</p>
                </div>
                <div className="shrink-0 pt-0.5">
                  <AudioPlayer
                    spanishText={trap.rightEs}
                    isOwner={isOwner}
                    hideSlow
                    iconOnly
                    onError={(msg) => onNotify(msg, 'error')}
                  />
                </div>
              </article>
            ))}
          </div>
        </div>
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0 left-1/2 h-px w-64 -translate-x-1/2 bg-linear-to-r from-transparent via-vice-violet/55 to-transparent"
        />
      </section>

      {/* 04 / Continuous Architectural Sentence-Rail Syntax Schematic */}
      <section id="guide-syntax" className="scroll-mt-24 md:scroll-mt-16 border-b border-hairline bg-white/92 py-12 sm:py-16">
        <div className="mx-auto w-full max-w-6xl space-y-7 px-3.5 sm:px-6">
          <GuideBandHeader
            num="04"
            icon={<Layers className="h-3.5 w-3.5 text-vice-violet" aria-hidden="true" />}
            eyebrow={t.guide.syntaxEyebrow}
            title={t.guide.syntaxTitle}
            subtitle={t.guide.syntaxSubtitle}
            actions={
              <UnderlineTabs
                scrollable
                value={syntaxMode}
                onChange={setSyntaxMode}
                options={SYNTAX_PATTERNS.map((p) => ({ value: p.id, label: pickText(p.label, lang) }))}
              />
            }
          />

          <div key={activeSyntax.id} className="studio-enter space-y-6">
            <p className="text-center text-xs leading-relaxed text-ink-muted sm:text-[13.5px] lg:text-left">
              {pickText(activeSyntax.summary, lang)}
            </p>

            {/* Overhead SVG arcs + continuous horizontal hairline rail */}
            <div className="pt-2">
              <SyntaxBlueprintSvg mode={activeSyntax.id} lang={lang} />
              <div className="relative grid grid-cols-2 gap-x-5 gap-y-6 lg:grid-cols-4 lg:gap-0">
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute top-2.75 right-[12.5%] left-[12.5%] hidden h-px bg-hairline-strong lg:block"
                />
                {activeSyntax.blocks.map((block, index) => {
                  const dotClass =
                    block.accent === 'vice'
                      ? 'border-vice-pink bg-vice-pink text-white'
                      : block.accent === 'ink'
                        ? 'border-ink bg-ink text-white'
                        : 'border-hairline-strong bg-white text-ink-subtle';

                  return (
                    <div
                      key={`${activeSyntax.id}-${index}`}
                      className="relative flex flex-col items-start border-t border-hairline pt-3.5 text-left lg:items-center lg:border-t-0 lg:px-3 lg:pt-0 lg:text-center"
                    >
                      <span
                        className={`relative z-10 inline-flex h-5.5 w-5.5 items-center justify-center rounded-full border font-mono text-[9.5px] font-bold ${dotClass}`}
                      >
                        {padIndex(index)}
                      </span>
                      <div
                        className={`mt-3 font-display text-xl leading-tight font-bold tracking-[-0.015em] sm:text-2xl lg:text-[1.75rem] ${
                          block.accent === 'vice'
                            ? 'vice-gradient-text'
                            : block.accent === 'muted'
                              ? 'text-ink-muted'
                              : 'text-ink'
                        }`}
                      >
                        {block.token}
                      </div>
                      <div className="mt-1 font-mono text-[9.5px] font-semibold tracking-[0.14em] uppercase text-ink-subtle">
                        {pickText(block.role, lang)}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-col items-start justify-between gap-4 border-t border-hairline pt-5 text-left sm:flex-row sm:items-center">
              <div className="space-y-0.5">
                <p className="font-display text-base font-bold text-ink sm:text-lg">{activeSyntax.fullEs}</p>
                <p className="text-xs italic text-ink-muted">{pickText(activeSyntax.translation, lang)}</p>
                <p className="pt-1 text-xs text-ink-subtle">{pickText(activeSyntax.tip, lang)}</p>
              </div>
              <div className="shrink-0">
                <AudioPlayer
                  spanishText={activeSyntax.fullEs}
                  isOwner={isOwner}
                  onError={(msg) => onNotify(msg, 'error')}
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 05 / Regular Endings & Boot-Verb Irregulars — asymmetric magazine spread */}
      <section id="guide-endings" className="scroll-mt-24 md:scroll-mt-16 border-b border-hairline bg-canvas/84 py-12 sm:py-16">
        <div className="mx-auto w-full max-w-6xl space-y-7 px-3.5 sm:px-6">
          <GuideBandHeader
            num="05"
            icon={<Table2 className="h-3.5 w-3.5 text-vice-pink" aria-hidden="true" />}
            eyebrow={t.guide.endingsEyebrow}
            title={t.guide.endingsTitle}
            subtitle={t.guide.endingsSubtitle}
            actions={
              <UnderlineTabs
                value={endingsView}
                onChange={setEndingsView}
                options={[
                  { value: 'regular', label: t.guide.endingsTabRegular },
                  { value: 'irregular', label: t.guide.endingsTabIrregular },
                ]}
              />
            }
          />

          {endingsView === 'regular' ? (
            <div key="regular" className="studio-enter grid gap-9 lg:grid-cols-[minmax(0,0.38fr)_minmax(0,1fr)] lg:gap-12">
              <div className="space-y-5">
                <div
                  ref={conjugationInd.containerRef}
                  className="relative divide-y divide-hairline border-y border-hairline"
                >
                  <span
                    ref={conjugationInd.barRef}
                    aria-hidden="true"
                    className="pointer-events-none absolute top-0 left-0 z-20 w-0.5 border-b-0! vice-gradient-bg opacity-0"
                  />
                  {CONJUGATION_GROUPS.map((group, idx) => {
                    const active = idx === conjugationIndex;
                    return (
                      <button
                        key={group.tenseLabel}
                        ref={conjugationInd.registerItem(idx)}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setConjugationIndex(idx)}
                        className={`relative z-10 flex w-full items-center justify-between px-3.5 py-3 text-left transition-colors ${
                          active ? 'bg-white/90 text-ink' : 'text-ink-muted hover:bg-white/50 hover:text-ink'
                        }`}
                      >
                        <span className="font-display text-sm font-bold">{group.tenseLabel}</span>
                        <span
                          className={`font-mono text-[10px] font-semibold ${
                            active ? 'text-vice-pink-deep' : 'text-ink-icon'
                          }`}
                        >
                          {group.level}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {activeConjugation.tenseLabel === 'Subjuntivo' && (
                  <div className="flex justify-center pt-1 lg:justify-start">
                    <VowelSwapDiagram />
                  </div>
                )}

                <p className="text-center text-xs leading-relaxed text-pretty text-ink-muted lg:text-left">
                  {pickText(activeConjugation.note, lang)}
                </p>
              </div>

              <div key={activeConjugation.tenseLabel} className="studio-enter overflow-x-auto border-y border-hairline">
                <table className="w-full text-xs sm:text-sm">
                  <thead className="border-b border-hairline font-mono text-[10px] tracking-[0.16em] uppercase text-ink-subtle">
                    <tr>
                      <th className="py-3 pr-3 pl-2 text-left sm:pr-5">{t.guide.personColumn}</th>
                      <th className="px-3 py-3 text-center text-vice-orange-deep sm:px-6">-AR</th>
                      <th className="px-3 py-3 text-center text-vice-pink-deep sm:px-6">-ER</th>
                      <th className="px-3 py-3 text-center text-vice-violet-deep sm:px-6">-IR</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-hairline/75 font-mono">
                    {activeConjugation.persons.map((person, rowIdx) => (
                      <tr key={person} className="transition-colors hover:bg-white/75">
                        <td className="py-3.5 pr-3 pl-2 text-left font-sans text-xs font-medium text-ink-muted sm:pr-5 sm:text-sm">
                          {person}
                        </td>
                        <td className="px-3 py-3.5 text-center font-semibold text-ink sm:px-6">
                          {activeConjugation.ar[rowIdx]}
                        </td>
                        <td className="px-3 py-3.5 text-center font-semibold text-ink sm:px-6">
                          {activeConjugation.er[rowIdx]}
                        </td>
                        <td className="px-3 py-3.5 text-center font-semibold text-ink sm:px-6">
                          {activeConjugation.ir[rowIdx]}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <div key="irregular" className="studio-enter grid gap-10 lg:grid-cols-[minmax(0,0.34fr)_minmax(0,1fr)] lg:gap-12">
              <div className="flex flex-col items-center lg:sticky lg:top-24 lg:self-start lg:items-start">
                <BootVerbDiagram lang={lang} />
              </div>

              <div className="space-y-8">
                {IRREGULAR_SNAPSHOTS.map((group) => (
                  <div key={group.title.en} className="space-y-3 text-left">
                    <div>
                      <div className="flex items-baseline gap-2.5">
                        <h3 className="font-display text-base font-bold text-ink sm:text-lg">
                          {pickText(group.title, lang)}
                        </h3>
                        <span className="font-mono text-[9.5px] font-semibold text-vice-pink-deep">{group.level}</span>
                      </div>
                      <p className="mt-0.5 text-xs leading-relaxed text-ink-muted">{pickText(group.subtitle, lang)}</p>
                    </div>
                    <dl className="divide-y divide-hairline border-y border-hairline">
                      {group.entries.map((entry) => (
                        <div
                          key={entry.base}
                          className="grid gap-1 py-2.5 sm:grid-cols-[150px_1fr] sm:items-baseline sm:gap-5"
                        >
                          <dt className="font-mono text-[10.5px] font-bold tracking-[0.12em] uppercase text-ink-strong">
                            {entry.base}
                          </dt>
                          <dd className="font-mono text-xs leading-relaxed text-ink-muted">{entry.forms}</dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* 06 / Twelve Periphrases (index + obsidian spotlight) & Street Reactions frieze */}
      <section id="guide-periphrases" className="scroll-mt-24 md:scroll-mt-16 bg-white/94 pt-12 pb-7 sm:pt-16 sm:pb-9">
        <div className="mx-auto w-full max-w-6xl space-y-12 px-3.5 sm:space-y-14 sm:px-6">
          <div className="space-y-7">
            <GuideBandHeader
              num="06"
              icon={<Sparkles className="h-3.5 w-3.5 text-vice-orange" aria-hidden="true" />}
              eyebrow={t.guide.periphrasisEyebrow}
              title={t.guide.periphrasisTitle}
              actions={<UnderlineTabs options={levelOptions} value={periphrasisLevel} onChange={setPeriphrasisLevel} />}
            />

            <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)] lg:gap-12">
              {/* Hairline-divided index list (expands inline on mobile, drives obsidian spotlight on desktop) */}
              <div
                key={periphrasisLevel}
                ref={periphrasisInd.containerRef}
                className="studio-enter relative divide-y divide-hairline border-y border-hairline"
              >
                <span
                  ref={periphrasisInd.barRef}
                  aria-hidden="true"
                  className="pointer-events-none absolute top-0 left-0 z-20 w-0.5 border-b-0! vice-gradient-bg opacity-0"
                />
                {visiblePeriphrases.map((card, idx) => {
                  const selected = card.formulaEs === activePeriphrasis.formulaEs;
                  return (
                    <div key={card.formulaEs}>
                      <button
                        ref={periphrasisInd.registerItem(card.formulaEs)}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => setSelectedPeriphrasisFormula(card.formulaEs)}
                        className={`flex w-full items-baseline justify-between gap-3 py-3.5 pr-2 pl-3.5 text-left transition-colors ${
                          selected ? 'bg-canvas' : 'hover:bg-canvas/60'
                        }`}
                      >
                        <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-3 gap-y-0.5">
                          <span className="font-mono text-[10px] tabular-nums text-ink-icon">{padIndex(idx)}</span>
                          <span
                            className={`font-display text-sm font-bold sm:text-[15px] ${
                              selected ? 'text-ink' : 'text-ink-strong'
                            }`}
                          >
                            {card.formulaEs}
                          </span>
                          <span className="text-xs text-ink-muted">{pickText(card.meaning, lang)}</span>
                        </div>
                        <span
                          className={`shrink-0 font-mono text-[9.5px] font-semibold ${
                            selected ? 'text-vice-pink-deep' : 'text-ink-icon'
                          }`}
                        >
                          {card.level}
                        </span>
                      </button>

                      {/* Mobile-only inline example drawer */}
                      <div className="lg:hidden">
                        <CollapsibleSection isOpen={selected}>
                          <div className="flex items-end justify-between gap-3 bg-canvas pr-3 pb-3.5 pl-9 text-left">
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-ink">{card.exampleEs}</p>
                              <p className="mt-0.5 text-xs italic text-ink-subtle">{pickText(card.translation, lang)}</p>
                            </div>
                            <AudioPlayer
                              spanishText={card.exampleEs}
                              isOwner={isOwner}
                              hideSlow
                              iconOnly
                              onError={(msg) => onNotify(msg, 'error')}
                            />
                          </div>
                        </CollapsibleSection>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop sticky obsidian spotlight stage */}
              <aside className="hidden lg:sticky lg:top-24 lg:block">
                <div
                  data-surface="dark"
                  className="home-dark-atmosphere relative overflow-hidden rounded-2xl border border-white/10 p-8 text-left text-white shadow-[0_28px_68px_-32px_rgba(0,0,0,0.8)]"
                >
                  <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[1.5px] vice-gradient-bg" />

                  <div className="flex items-center justify-between gap-3">
                    <div className="inline-flex items-center gap-2 font-mono text-[10px] font-semibold tracking-[0.16em] uppercase text-zinc-400">
                      <span className="text-vice-pink">{activePeriphrasis.level}</span>
                      <span className="text-white/25">/</span>
                      <span className="tabular-nums">
                        {padIndex(activePeriphrasisIdx)} / {padIndex(visiblePeriphrases.length - 1)}
                      </span>
                    </div>
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => stepPeriphrasis(-1)}
                        aria-label={lang === 'en' ? 'Previous construction' : 'Poprzednia konstrukcja'}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-white/15 text-zinc-300 transition-colors hover:border-white/40 hover:text-white"
                      >
                        <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => stepPeriphrasis(1)}
                        aria-label={lang === 'en' ? 'Next construction' : 'Następna konstrukcja'}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-white/15 text-zinc-300 transition-colors hover:border-white/40 hover:text-white"
                      >
                        <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  <div key={activePeriphrasis.formulaEs} className="studio-enter mt-6 space-y-6">
                    <div>
                      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1 font-mono text-base font-bold">
                        {formulaParts.map((part, idx) => (
                          <Fragment key={part}>
                            {idx > 0 && <span className="text-vice-pink">+</span>}
                            <span className={idx === 0 ? 'text-white' : 'text-zinc-300'}>{part}</span>
                          </Fragment>
                        ))}
                      </div>
                      <p className="mt-2 text-sm text-zinc-300">{pickText(activePeriphrasis.meaning, lang)}</p>
                    </div>

                    <div className="space-y-2 border-t border-white/12 pt-5">
                      <p className="font-display text-2xl leading-snug font-bold text-white">
                        {activePeriphrasis.exampleEs}
                      </p>
                      <p className="text-xs italic text-zinc-400">{pickText(activePeriphrasis.translation, lang)}</p>
                    </div>

                    <AudioPlayer
                      spanishText={activePeriphrasis.exampleEs}
                      isOwner={isOwner}
                      onError={(msg) => onNotify(msg, 'error')}
                    />
                  </div>
                </div>
              </aside>
            </div>
          </div>

          {/* Clean casual everyday Spanish reactions — borderless typographic frieze */}
          <div className="space-y-5 pt-2">
            <div className="flex flex-wrap items-center justify-center gap-2 text-center md:justify-start md:text-left">
              <MessageCircle className="h-3.5 w-3.5 text-vice-pink" aria-hidden="true" />
              <span className="font-mono text-[10px] font-semibold tracking-[0.16em] uppercase text-ink-subtle">
                {t.guide.streetEyebrow}
              </span>
              <span className="studio-nav-slash h-3!" aria-hidden="true" />
              <span className="text-xs font-medium text-ink-muted">{t.guide.streetTitle}</span>
            </div>

            <div className="grid gap-x-14 border-y border-hairline md:grid-cols-2">
              {STREET_EXPRESSIONS.map((item, idx) => (
                <div
                  key={item.phraseEs}
                  className="flex items-center justify-between gap-3 border-b border-hairline py-3.5 text-left last:border-b-0 md:nth-last-2:border-b-0"
                >
                  <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-0.5">
                    <span className="font-mono text-[10px] tabular-nums text-ink-icon">{padIndex(idx)}</span>
                    <span className="font-display text-lg font-bold text-ink">{item.phraseEs}</span>
                    <span className="text-xs text-ink-muted">{pickText(item.meaning, lang)}</span>
                  </div>
                  <AudioPlayer
                    spanishText={item.phraseEs}
                    isOwner={isOwner}
                    hideSlow
                    iconOnly
                    onError={(msg) => onNotify(msg, 'error')}
                  />
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
