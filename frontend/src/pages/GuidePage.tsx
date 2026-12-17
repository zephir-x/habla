import { useEffect, useMemo, useState } from 'react';
import { ArrowLeftRight, Clock3, Compass, Layers, Sparkles, Table2 } from 'lucide-react';
import { audioPlayback } from '../api/audioPlayback';
import { AudioPlayer } from '../components/AudioPlayer';
import { CollapsibleSection } from '../components/CollapsibleSection';
import { LiquidInkBackdrop } from '../components/LiquidInkBackdrop';
import type { NotificationVariant } from '../components/NotificationDock';
import { SegmentedControl, type SegmentedOption } from '../components/SegmentedControl';
import { SmartCheckCard } from '../components/SmartCheckCard';
import { StudioMetaBadge } from '../components/StudioMetaBadge';
import { StudioTooltip } from '../components/StudioTooltip';
import {
  CONJUGATION_GROUPS,
  GUSTAR_OBJECTS,
  GUSTAR_PERSONS,
  GUSTAR_VERBS,
  PAST_STORY_COMPARISON,
  PERIPHRASIS_CARDS,
  POR_PARA_CONTRASTS,
  POR_PARA_RULES,
  SER_ESTAR_CONTRASTS,
  SER_ESTAR_HAY_RULES,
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
type CompassTab = 'ser_estar' | 'por_para' | 'past_three' | 'gustar';
type SyntaxModeId = 'affirmative' | 'negative' | 'question' | 'reflexive';

function DecisionMatrixPanel({
  rules,
  contrasts,
  contrastsHeading,
  isOwner,
  onNotify,
}: {
  rules: readonly DecisionRuleItem[];
  contrasts: readonly ContrastPair[];
  contrastsHeading: string;
  isOwner: boolean;
  onNotify: (message: string, variant?: NotificationVariant) => void;
}) {
  const { lang } = useI18n();

  return (
    <div className="space-y-4">
      <div className={`grid gap-3 ${rules.length === 3 ? 'md:grid-cols-3' : 'md:grid-cols-2'}`}>
        {rules.map((rule, idx) => (
          <div
            key={rule.tag}
            className="studio-interactive-row flex flex-col justify-between rounded-2xl border border-hairline bg-canvas p-4 text-left"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`font-mono text-xs font-bold uppercase tracking-[0.14em] ${
                    idx === 0
                      ? 'text-vice-orange-deep'
                      : idx === 1
                        ? 'text-vice-pink-deep'
                        : 'text-vice-violet-deep'
                  }`}
                >
                  {rule.tag}
                </span>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-ink-muted">{pickText(rule.useCase, lang)}</p>
              <div className="mt-3 rounded-xl border border-hairline bg-white px-3 py-2.5">
                <p className="text-xs font-semibold text-ink sm:text-sm">{rule.exampleEs}</p>
                <p className="mt-0.5 text-[11px] italic text-ink-subtle">{pickText(rule.translation, lang)}</p>
              </div>
            </div>
            <div className="mt-3">
              <AudioPlayer
                spanishText={rule.exampleEs}
                isOwner={isOwner}
                onError={(msg) => onNotify(msg, 'error')}
              />
            </div>
          </div>
        ))}
      </div>

      <div className="rounded-2xl border border-hairline bg-white p-4">
        <div className="mb-3 text-center font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-subtle md:text-left">
          {contrastsHeading}
        </div>
        <div className={`grid gap-2.5 ${contrasts.length === 3 ? 'lg:grid-cols-3' : 'md:grid-cols-2'}`}>
          {contrasts.map((pair) => (
            <div
              key={`${pair.leftEs}-${pair.rightEs}`}
              className="grid grid-cols-2 divide-x divide-hairline overflow-hidden rounded-xl border border-hairline bg-canvas text-left"
            >
              <div className="p-3">
                <span className="font-mono text-[9.5px] font-bold uppercase tracking-wider text-vice-orange-deep">
                  {pair.leftLabel}
                </span>
                <p className="mt-0.5 text-xs font-bold text-ink sm:text-sm">{pair.leftEs}</p>
                <p className="mt-0.5 text-[11px] leading-snug text-ink-muted">{pickText(pair.leftMeaning, lang)}</p>
              </div>
              <div className="p-3">
                <span className="font-mono text-[9.5px] font-bold uppercase tracking-wider text-vice-violet-deep">
                  {pair.rightLabel}
                </span>
                <p className="mt-0.5 text-xs font-bold text-ink sm:text-sm">{pair.rightEs}</p>
                <p className="mt-0.5 text-[11px] leading-snug text-ink-muted">{pickText(pair.rightMeaning, lang)}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// Public interactive A1-A2 European Spanish visual cheat sheet + AI phrase checker with lazy Lucia audio playback.
export function GuidePage({
  isActive,
  isOwner,
  sandboxAvailable,
  onRefreshAuth,
  onNotify,
}: GuidePageProps) {
  const { lang, t } = useI18n();

  const [scenarioId, setScenarioId] = useState<string>(TENSE_SCENARIOS[0].id);
  const [levelFilter, setLevelFilter] = useState<LevelFilter>('all');
  const [selectedTenseId, setSelectedTenseId] = useState<TenseId>('indefinido');
  const [compareEnabled, setCompareEnabled] = useState(false);
  const [compareTenseId, setCompareTenseId] = useState<TenseId>('imperfecto');

  const [compassTab, setCompassTab] = useState<CompassTab>('ser_estar');
  const [gustarPersonId, setGustarPersonId] = useState<string>('yo');
  const [gustarVerbId, setGustarVerbId] = useState<string>('gustar');
  const [gustarObjectId, setGustarObjectId] = useState<string>('tapas');

  const [syntaxMode, setSyntaxMode] = useState<SyntaxModeId>('affirmative');
  const [conjugationIndex, setConjugationIndex] = useState<number>(0);

  useEffect(() => {
    if (!isActive) {
      audioPlayback.stop();
    }
  }, [isActive]);

  const visibleTenses = useMemo<readonly TenseDefinition[]>(() => {
    if (levelFilter === 'all') {
      return TENSE_DEFINITIONS;
    }
    return TENSE_DEFINITIONS.filter((item) => item.level === levelFilter);
  }, [levelFilter]);

  const effectivePrimaryTense = useMemo<TenseDefinition>(() => {
    return visibleTenses.find((item) => item.id === selectedTenseId) ?? visibleTenses[0];
  }, [selectedTenseId, visibleTenses]);

  const effectiveCompareTense = useMemo<TenseDefinition>(() => {
    const candidate = visibleTenses.find(
      (item) => item.id === compareTenseId && item.id !== effectivePrimaryTense.id,
    );
    if (candidate) {
      return candidate;
    }
    return visibleTenses.find((item) => item.id !== effectivePrimaryTense.id) ?? effectivePrimaryTense;
  }, [compareTenseId, effectivePrimaryTense, visibleTenses]);

  const activeScenario = useMemo(
    () => TENSE_SCENARIOS.find((item) => item.id === scenarioId) ?? TENSE_SCENARIOS[0],
    [scenarioId],
  );

  const levelOptions = useMemo<readonly SegmentedOption<LevelFilter>[]>(
    () => [
      { value: 'all', label: t.guide.levelAll },
      { value: 'A1', label: 'A1' },
      { value: 'A2', label: 'A2' },
    ],
    [t.guide.levelAll],
  );

  const compassOptions = useMemo<readonly SegmentedOption<CompassTab>[]>(
    () => [
      { value: 'ser_estar', label: t.guide.tabSerEstar },
      { value: 'por_para', label: t.guide.tabPorPara },
      { value: 'past_three', label: t.guide.tabPastThree },
      { value: 'gustar', label: t.guide.tabGustar },
    ],
    [t.guide.tabGustar, t.guide.tabPastThree, t.guide.tabPorPara, t.guide.tabSerEstar],
  );

  const activeSyntax = useMemo(
    () => SYNTAX_PATTERNS.find((item) => item.id === syntaxMode) ?? SYNTAX_PATTERNS[0],
    [syntaxMode],
  );

  const gustarPerson = GUSTAR_PERSONS.find((p) => p.id === gustarPersonId) ?? GUSTAR_PERSONS[0];
  const gustarVerb = GUSTAR_VERBS.find((v) => v.id === gustarVerbId) ?? GUSTAR_VERBS[0];
  const gustarObject = GUSTAR_OBJECTS.find((o) => o.id === gustarObjectId) ?? GUSTAR_OBJECTS[0];
  const gustarConjugated = gustarObject.isPlural ? gustarVerb.plural : gustarVerb.singular;
  const gustarSentenceEs = `${gustarPerson.emphasis} ${gustarPerson.pronoun} ${gustarConjugated} ${gustarObject.textEs}.`;

  const activeConjugation = CONJUGATION_GROUPS[conjugationIndex] ?? CONJUGATION_GROUPS[0];

  const visibleZones = useMemo(() => {
    const ordered: readonly { zone: TenseZone; label: string }[] = [
      { zone: 'past', label: t.guide.zonePast },
      { zone: 'present', label: t.guide.zonePresent },
      { zone: 'future', label: t.guide.zoneFuture },
      { zone: 'mood', label: t.guide.zoneMood },
    ];
    return ordered
      .map((entry) => ({
        ...entry,
        items: visibleTenses.filter((tense) => tense.zone === entry.zone),
      }))
      .filter((entry) => entry.items.length > 0);
  }, [visibleTenses, t.guide.zoneFuture, t.guide.zoneMood, t.guide.zonePast, t.guide.zonePresent]);

  const zoneGridClass =
    visibleZones.length === 3
      ? 'sm:grid-cols-3'
      : visibleZones.length === 2
        ? 'sm:grid-cols-2'
        : visibleZones.length === 1
          ? 'max-w-md mx-auto'
          : 'sm:grid-cols-2 lg:grid-cols-4';

  const showComparePanel = compareEnabled && visibleTenses.length > 1;

  const renderTenseDetailCard = (tense: TenseDefinition, isSecondary = false) => {
    const line = activeScenario.lines[tense.id];
    return (
      <div
        key={`${tense.id}-${activeScenario.id}-${isSecondary ? 'b' : 'a'}`}
        className={`studio-enter flex h-full flex-col justify-between rounded-2xl border p-4 text-left sm:p-5 ${
          isSecondary ? 'border-vice-violet/30 bg-vice-violet/4' : 'border-hairline bg-canvas'
        }`}
      >
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-display text-base font-bold text-ink sm:text-lg">{tense.nameEs}</h3>
                <span className="rounded border border-hairline bg-white px-1.5 py-0.5 font-mono text-[10px] font-semibold text-ink-strong">
                  {tense.level}
                </span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-ink-muted">{pickText(tense.whenToUse, lang)}</p>
            </div>
          </div>

          {/* Highlighted sentence with Vice gradient verb form */}
          <div className="rounded-xl border border-hairline bg-white p-3.5 shadow-2xs">
            <p className="font-display text-base font-semibold leading-snug text-ink sm:text-lg">
              <span>{line.before}</span>
              <span className="vice-gradient-text font-bold">{line.highlight}</span>
              <span>{line.after}</span>
            </p>
            <p className="mt-1 text-xs italic text-ink-muted">{pickText(line.translation, lang)}</p>
            <div className="mt-3">
              <AudioPlayer
                spanishText={line.fullEs}
                isOwner={isOwner}
                onError={(msg) => onNotify(msg, 'error')}
              />
            </div>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2">
            <div className="rounded-xl border border-hairline bg-white/80 px-3 py-2">
              <div className="font-mono text-[9.5px] font-semibold uppercase tracking-[0.14em] text-ink-subtle">
                {t.guide.formulaLabel}
              </div>
              <div className="mt-0.5 font-mono text-xs font-semibold text-ink">{tense.formula}</div>
            </div>

            <div className="rounded-xl border border-hairline bg-white/80 px-3 py-2">
              <div className="font-mono text-[9.5px] font-semibold uppercase tracking-[0.14em] text-ink-subtle">
                {t.guide.markersLabel}
              </div>
              <div className="mt-1 flex flex-wrap gap-1">
                {tense.markers.map((marker) => (
                  <span
                    key={marker}
                    className="rounded-md bg-surface-soft px-1.5 py-0.5 font-mono text-[10px] font-medium text-ink-strong"
                  >
                    {marker}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* Open-canvas editorial header aligned identically to Rozmowa & Trening */}
      <header className="flex flex-col items-center space-y-2 text-center md:items-start md:text-left">
        <div className="flex w-full flex-wrap items-center justify-center gap-2 md:justify-between">
          <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-subtle sm:text-[11px]">
            {t.guide.eyebrow}
          </span>
          <StudioMetaBadge label={t.guide.badgeLabel} value={t.guide.badgeValue} />
        </div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">
          {t.guide.title}
        </h1>
        <div className="h-0.5 w-16 rounded-full vice-gradient-flow" aria-hidden="true" />
        <p className="max-w-3xl pt-0.5 text-[13px] leading-relaxed text-ink-muted sm:text-sm">{t.guide.intro}</p>
      </header>

      {/* Pillar 2: Instant Smart Spanish Checker & Translator with lazy Lucia TTS */}
      <SmartCheckCard
        isOwner={isOwner}
        sandboxAvailable={sandboxAvailable}
        onRefreshAuth={onRefreshAuth}
        onNotify={onNotify}
      />

      {/* Pillar 1A: Interactive Tense Timeline (One sentence across all A1-A2 tenses) */}
      <section className="studio-frame vice-hairline-top overflow-hidden p-5 sm:p-6">
        <div className="flex flex-col items-center justify-between gap-4 text-center lg:flex-row lg:items-end lg:text-left">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-subtle">
              <Clock3 className="h-3.5 w-3.5 text-vice-orange" aria-hidden="true" />
              <span>{t.guide.timelineEyebrow}</span>
            </div>
            <h2 className="font-display text-lg font-bold tracking-tight text-ink sm:text-xl">
              {t.guide.timelineTitle}
            </h2>
            <p className="max-w-xl text-xs leading-relaxed text-ink-muted sm:text-[13px]">
              {t.guide.timelineSubtitle}
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center justify-center gap-2 lg:flex-nowrap">
            <SegmentedControl options={levelOptions} value={levelFilter} onChange={setLevelFilter} />
            <StudioTooltip content={t.tooltips.tenseCompareBody}>
              <button
                type="button"
                onClick={() => setCompareEnabled((prev) => !prev)}
                aria-pressed={compareEnabled}
                className={`inline-flex h-9.5 shrink-0 items-center gap-1.5 px-3.5 text-xs ${
                  compareEnabled ? 'studio-btn-primary' : 'studio-btn-secondary'
                }`}
              >
                <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{compareEnabled ? t.guide.compareToggleOn : t.guide.compareToggleOff}</span>
              </button>
            </StudioTooltip>
          </div>
        </div>

        {/* Scenario selector chips */}
        <div className="mt-4 flex flex-wrap items-center justify-center gap-1.5 border-y border-surface-soft py-3">
          <span className="mr-1 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-subtle">
            {t.guide.scenarioLabel}:
          </span>
          {TENSE_SCENARIOS.map((scenario) => {
            const isSelected = scenario.id === activeScenario.id;
            return (
              <button
                key={scenario.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => setScenarioId(scenario.id)}
                className={`rounded-full border px-3 py-1 text-xs font-medium transition-all ${
                  isSelected
                    ? 'border-ink bg-ink text-white shadow-xs'
                    : 'border-hairline bg-canvas text-ink-muted hover:border-hairline-strong hover:text-ink'
                }`}
              >
                {pickText(scenario.label, lang)}
              </button>
            );
          })}
        </div>

        {/* Symmetrical timeline rail: dynamically centers 3 zones on A1/A2 filters with borderless soft-glow tense chips */}
        <div className="mt-5">
          <div className={`grid gap-4 ${zoneGridClass}`}>
            {visibleZones.map(({ zone, label, items }) => (
              <div
                key={zone}
                className="flex flex-col items-center rounded-2xl border border-hairline/80 bg-canvas/60 px-3 py-3.5 text-center"
              >
                <div className="flex items-center justify-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-subtle">
                  <span
                    className={`h-2 w-2 rounded-full ${
                      zone === 'past'
                        ? 'bg-vice-orange'
                        : zone === 'present'
                          ? 'bg-vice-pink'
                          : zone === 'future'
                            ? 'bg-vice-violet'
                            : 'bg-ink'
                    }`}
                    aria-hidden="true"
                  />
                  <span>{label}</span>
                </div>

                <div
                  className={`my-2.5 h-0.5 w-12 rounded-full ${
                    zone === 'past'
                      ? 'bg-vice-orange/50'
                      : zone === 'present'
                        ? 'bg-vice-pink/50'
                        : zone === 'future'
                          ? 'bg-vice-violet/50'
                          : 'bg-ink/30'
                  }`}
                  aria-hidden="true"
                />

                <div className="flex flex-wrap items-center justify-center gap-2">
                  {items.map((tense) => {
                    const isPrimary = tense.id === effectivePrimaryTense.id;
                    const isCompare = showComparePanel && tense.id === effectiveCompareTense.id;
                    return (
                      <button
                        key={tense.id}
                        type="button"
                        aria-pressed={isPrimary || isCompare}
                        onClick={() => setSelectedTenseId(tense.id)}
                        className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-all duration-300 ${
                          isPrimary
                            ? 'bg-ink text-white shadow-[0_10px_22px_-12px_rgba(9,9,11,0.55),0_4px_14px_-8px_rgba(236,72,153,0.45)]'
                            : isCompare
                              ? 'bg-linear-to-r from-vice-pink/15 via-vice-violet/15 to-vice-orange/12 text-vice-violet-deep shadow-[0_6px_18px_-10px_rgba(139,92,246,0.4)]'
                              : 'bg-white text-ink-strong shadow-[0_2px_10px_-6px_rgba(9,9,11,0.16)] hover:-translate-y-0.5 hover:bg-linear-to-r hover:from-vice-orange/10 hover:via-vice-pink/12 hover:to-vice-violet/10 hover:shadow-[0_8px_20px_-10px_rgba(236,72,153,0.38)]'
                        }`}
                      >
                        <span>{tense.shortName}</span>
                        <span
                          className={`font-mono text-[9.5px] ${
                            isPrimary ? 'text-zinc-300' : 'text-ink-subtle'
                          }`}
                        >
                          {tense.level}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Smooth collapsible selector for the second comparison tense */}
        <CollapsibleSection isOpen={showComparePanel}>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-1.5 rounded-xl border border-vice-violet/25 bg-vice-violet/5 px-3 py-2.5">
            <span className="mr-1 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-vice-violet-deep">
              {t.guide.compareSecondLabel}:
            </span>
            {visibleTenses
              .filter((item) => item.id !== effectivePrimaryTense.id)
              .map((item) => {
                const active = item.id === effectiveCompareTense.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setCompareTenseId(item.id)}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition-all duration-200 ${
                      active
                        ? 'bg-vice-violet text-white shadow-[0_4px_12px_-6px_rgba(139,92,246,0.6)]'
                        : 'bg-white text-ink-muted shadow-2xs hover:bg-vice-violet/10 hover:text-ink'
                    }`}
                  >
                    {item.shortName}
                  </button>
                );
              })}
          </div>
        </CollapsibleSection>

        {/* Active Tense Card(s) with smooth horizontal glide on desktop (max-h-0 when collapsed prevents vertical stretching) */}
        <div
          className={`mt-4 grid transition-[grid-template-columns,gap] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            showComparePanel ? 'lg:grid-cols-[1fr_1fr] lg:gap-4' : 'lg:grid-cols-[1fr_0fr] lg:gap-0'
          }`}
        >
          <div className="min-w-0">{renderTenseDetailCard(effectivePrimaryTense)}</div>

          {/* Desktop smooth horizontal reveal without vertical overflow when collapsed */}
          <div
            aria-hidden={!showComparePanel}
            className={`hidden min-w-0 overflow-hidden transition-[opacity,max-height] duration-500 lg:block ${
              showComparePanel ? 'max-h-200 opacity-100' : 'pointer-events-none max-h-0 opacity-0'
            }`}
          >
            {renderTenseDetailCard(effectiveCompareTense, true)}
          </div>

          {/* Mobile / tablet smooth vertical reveal using shared CollapsibleSection */}
          <div className="lg:hidden">
            <CollapsibleSection isOpen={showComparePanel}>
              <div className="pt-4">{renderTenseDetailCard(effectiveCompareTense, true)}</div>
            </CollapsibleSection>
          </div>
        </div>
      </section>

      {/* Pillar 1B: Four A1-A2 Decision Compasses (Ser/Estar/Hay, Por/Para, 3 Past Tenses SVG, Gustar Builder) */}
      <section className="studio-frame overflow-hidden p-5 sm:p-6">
        <div className="flex flex-col items-center justify-between gap-4 text-center lg:flex-row lg:items-end lg:text-left">
          <div className="max-w-md space-y-1 lg:max-w-sm">
            <div className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-subtle">
              <Compass className="h-3.5 w-3.5 text-vice-pink" aria-hidden="true" />
              <span>{t.guide.compassEyebrow}</span>
            </div>
            <h2 className="font-display text-lg font-bold tracking-tight text-ink sm:text-xl">
              {t.guide.compassTitle}
            </h2>
            <p className="text-xs leading-relaxed text-ink-muted sm:text-[13px]">{t.guide.compassSubtitle}</p>
          </div>

          <div className="no-scrollbar w-full shrink-0 overflow-x-auto pb-1 md:overflow-visible lg:w-auto lg:pb-0">
            <div className="mx-auto w-max lg:mx-0">
              <SegmentedControl options={compassOptions} value={compassTab} onChange={setCompassTab} />
            </div>
          </div>
        </div>

        <div key={compassTab} className="studio-enter mt-5">
          {compassTab === 'ser_estar' && (
            <DecisionMatrixPanel
              rules={SER_ESTAR_HAY_RULES}
              contrasts={SER_ESTAR_CONTRASTS}
              contrastsHeading={t.guide.contrastsHeading}
              isOwner={isOwner}
              onNotify={onNotify}
            />
          )}

          {compassTab === 'por_para' && (
            <DecisionMatrixPanel
              rules={POR_PARA_RULES}
              contrasts={POR_PARA_CONTRASTS}
              contrastsHeading={t.guide.contrastsHeading}
              isOwner={isOwner}
              onNotify={onNotify}
            />
          )}

          {compassTab === 'past_three' && (
            <div className="space-y-4">
              {/* Crisp inline SVG narrative diagram: continuous Imperfecto wave, sharp Indefinido dot, open Perfecto window */}
              <div className="rounded-2xl border border-hairline bg-canvas p-4 sm:p-5">
                <svg
                  viewBox="0 0 720 150"
                  role="img"
                  aria-label={pickText(PAST_STORY_COMPARISON.title, lang)}
                  className="h-auto w-full"
                >
                  <defs>
                    <linearGradient id="hablaPastGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                      <stop offset="0%" stopColor="var(--color-vice-orange)" />
                      <stop offset="52%" stopColor="var(--color-vice-pink)" />
                      <stop offset="100%" stopColor="var(--color-vice-violet)" />
                    </linearGradient>
                  </defs>

                  {/* Base timeline axis */}
                  <line x1="24" y1="112" x2="696" y2="112" stroke="var(--color-hairline-strong)" strokeWidth="2" />
                  <circle cx="678" cy="112" r="5" fill="var(--color-ink)" />
                  <text
                    x="678"
                    y="136"
                    textAnchor="middle"
                    fill="var(--color-ink)"
                    fontSize="11"
                    fontFamily="JetBrains Mono, monospace"
                    fontWeight="600"
                  >
                    {lang === 'en' ? 'NOW' : 'TERAZ'}
                  </text>

                  {/* Imperfecto continuous background wave */}
                  <path
                    d="M 36 52 Q 86 24, 136 52 T 236 52 T 336 52"
                    fill="none"
                    stroke="var(--color-vice-orange)"
                    strokeWidth="4"
                    strokeLinecap="round"
                  />
                  <text
                    x="180"
                    y="22"
                    textAnchor="middle"
                    fill="var(--color-vice-orange-deep)"
                    fontSize="12"
                    fontFamily="JetBrains Mono, monospace"
                    fontWeight="600"
                  >
                    {lang === 'en' ? 'IMPERFECTO (background / habit)' : 'IMPERFECTO (tło / film)'}
                  </text>

                  {/* Indefinido sharp interrupting point */}
                  <line
                    x1="212"
                    y1="52"
                    x2="212"
                    y2="112"
                    stroke="var(--color-vice-pink)"
                    strokeWidth="2.5"
                    strokeDasharray="4 4"
                  />
                  <circle cx="212" cy="52" r="9" fill="var(--color-vice-pink)" />
                  <text
                    x="212"
                    y="136"
                    textAnchor="middle"
                    fill="var(--color-vice-pink-deep)"
                    fontSize="12"
                    fontFamily="JetBrains Mono, monospace"
                    fontWeight="600"
                  >
                    {lang === 'en' ? 'INDEFINIDO (single point / event)' : 'INDEFINIDO (punkt / fakt)'}
                  </text>

                  {/* Perfecto open window reaching NOW */}
                  <rect
                    x="448"
                    y="38"
                    width="230"
                    height="46"
                    rx="14"
                    fill="url(#hablaPastGrad)"
                    fillOpacity="0.14"
                    stroke="var(--color-vice-violet)"
                    strokeWidth="2"
                  />
                  <text
                    x="563"
                    y="65"
                    textAnchor="middle"
                    fill="var(--color-vice-violet-deep)"
                    fontSize="12"
                    fontFamily="JetBrains Mono, monospace"
                    fontWeight="600"
                  >
                    {lang === 'en' ? 'PERFECTO (today / this week)' : 'PERFECTO (hoy / esta semana)'}
                  </text>
                </svg>

                <div className="mt-4 grid gap-3 md:grid-cols-3">
                  {PAST_STORY_COMPARISON.segments.map((seg, idx) => (
                    <div key={seg.tense} className="rounded-xl border border-hairline bg-white p-3 text-left">
                      <span
                        className={`font-mono text-[10px] font-bold uppercase tracking-wider ${
                          idx === 0
                            ? 'text-vice-orange-deep'
                            : idx === 1
                              ? 'text-vice-pink-deep'
                              : 'text-vice-violet-deep'
                        }`}
                      >
                        {seg.tense}
                      </span>
                      <p className="mt-1 font-display text-sm font-bold text-ink">{seg.phraseEs}</p>
                      <p className="mt-0.5 text-xs text-ink-muted">{pickText(seg.role, lang)}</p>
                    </div>
                  ))}
                </div>

                <div className="mt-4 flex flex-col items-start justify-between gap-3 rounded-xl border border-hairline bg-white p-4 text-left sm:flex-row sm:items-center">
                  <div className="space-y-1">
                    <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-subtle">
                      {pickText(PAST_STORY_COMPARISON.title, lang)}
                    </div>
                    <p className="font-display text-sm font-bold text-ink sm:text-base">
                      {PAST_STORY_COMPARISON.storyEs}
                    </p>
                    <p className="text-xs italic text-ink-muted">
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
            </div>
          )}

          {compassTab === 'gustar' && (
            <div className="space-y-4 rounded-2xl border border-hairline bg-canvas p-4 text-left sm:p-5">
              <div className="grid gap-4 md:grid-cols-3">
                <div className="space-y-2">
                  <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-subtle">
                    {t.guide.gustarPersonLabel}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {GUSTAR_PERSONS.map((person) => {
                      const active = person.id === gustarPerson.id;
                      return (
                        <button
                          key={person.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setGustarPersonId(person.id)}
                          className={`rounded-xl border px-2.5 py-1.5 text-xs font-medium transition-all ${
                            active
                              ? 'border-ink bg-ink text-white'
                              : 'border-hairline bg-white text-ink-strong hover:border-vice-pink/40'
                          }`}
                        >
                          <span className="font-mono font-bold">{person.pronoun}</span>{' '}
                          <span className={active ? 'text-zinc-300' : 'text-ink-subtle'}>
                            ({pickText(person.label, lang)})
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-subtle">
                    {t.guide.gustarVerbLabel}
                  </div>
                  <div className="flex flex-col gap-1.5">
                    {GUSTAR_VERBS.map((verb) => {
                      const active = verb.id === gustarVerb.id;
                      return (
                        <button
                          key={verb.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setGustarVerbId(verb.id)}
                          className={`flex items-center justify-between rounded-xl border px-3 py-1.5 text-xs font-medium transition-all ${
                            active
                              ? 'border-ink bg-ink text-white'
                              : 'border-hairline bg-white text-ink-strong hover:border-vice-pink/40'
                          }`}
                        >
                          <span className="font-semibold">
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

                <div className="space-y-2">
                  <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-subtle">
                    {t.guide.gustarObjectLabel}
                  </div>
                  <div className="flex flex-col gap-1.5">
                    {GUSTAR_OBJECTS.map((obj) => {
                      const active = obj.id === gustarObject.id;
                      return (
                        <button
                          key={obj.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setGustarObjectId(obj.id)}
                          className={`flex items-center justify-between rounded-xl border px-3 py-1.5 text-xs font-medium transition-all ${
                            active
                              ? 'border-ink bg-ink text-white'
                              : 'border-hairline bg-white text-ink-strong hover:border-vice-pink/40'
                          }`}
                        >
                          <span className="font-semibold">{obj.textEs}</span>
                          <span className={active ? 'text-zinc-300' : 'text-ink-subtle'}>
                            {obj.isPlural ? 'PL (-n)' : 'SG'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Live assembled Gustar block preview */}
              <div className="flex flex-col items-start justify-between gap-3 rounded-2xl border border-hairline bg-white p-4 sm:flex-row sm:items-center">
                <div className="space-y-1.5">
                  <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-subtle">
                    {t.guide.gustarResultLabel}
                  </div>
                  <p className="font-display text-lg font-bold text-ink sm:text-xl">
                    <span className="text-ink-muted">{gustarPerson.emphasis} </span>
                    <span className="text-vice-orange-deep">{gustarPerson.pronoun} </span>
                    <span className="vice-gradient-text">{gustarConjugated} </span>
                    <span>{gustarObject.textEs}.</span>
                  </p>
                  <p className="text-xs leading-relaxed text-ink-muted">{t.guide.gustarRuleHint}</p>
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
      </section>

      {/* Pillar 1C: Interactive Syntax Building Blocks */}
      <section className="studio-frame overflow-hidden p-5 sm:p-6">
        <div className="flex flex-col items-center justify-between gap-4 text-center md:flex-row md:items-end md:text-left">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-subtle">
              <Layers className="h-3.5 w-3.5 text-vice-violet" aria-hidden="true" />
              <span>{t.guide.syntaxEyebrow}</span>
            </div>
            <h2 className="font-display text-lg font-bold tracking-tight text-ink sm:text-xl">
              {t.guide.syntaxTitle}
            </h2>
            <p className="text-xs leading-relaxed text-ink-muted sm:text-[13px]">{t.guide.syntaxSubtitle}</p>
          </div>

          <div className="flex flex-wrap justify-center gap-1.5">
            {SYNTAX_PATTERNS.map((pattern) => {
              const active = pattern.id === activeSyntax.id;
              return (
                <button
                  key={pattern.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setSyntaxMode(pattern.id)}
                  className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-all ${
                    active
                      ? 'border-ink bg-ink text-white'
                      : 'border-hairline bg-canvas text-ink-muted hover:border-hairline-strong hover:text-ink'
                  }`}
                >
                  {pickText(pattern.label, lang)}
                </button>
              );
            })}
          </div>
        </div>

        <div key={activeSyntax.id} className="studio-enter mt-5 space-y-4">
          <p className="text-center text-xs leading-relaxed text-ink-muted md:text-left sm:text-[13px]">
            {pickText(activeSyntax.summary, lang)}
          </p>

          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {activeSyntax.blocks.map((block, index) => (
              <div
                key={`${activeSyntax.id}-${index}`}
                className={`rounded-2xl border p-3.5 text-center sm:text-left ${
                  block.accent === 'vice'
                    ? 'border-vice-pink/35 bg-vice-pink/6'
                    : block.accent === 'ink'
                      ? 'border-hairline-strong bg-white'
                      : 'border-hairline bg-canvas'
                }`}
              >
                <div className="font-mono text-[9.5px] font-semibold uppercase tracking-[0.14em] text-ink-subtle">
                  0{index + 1} · {pickText(block.role, lang)}
                </div>
                <div
                  className={`mt-1.5 font-display text-base font-bold sm:text-lg ${
                    block.accent === 'vice'
                      ? 'vice-gradient-text'
                      : block.accent === 'muted'
                        ? 'text-ink-muted'
                        : 'text-ink'
                  }`}
                >
                  {block.token}
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-col items-start justify-between gap-3 rounded-2xl border border-hairline bg-canvas p-4 text-left sm:flex-row sm:items-center">
            <div className="space-y-1">
              <p className="font-display text-base font-bold text-ink">{activeSyntax.fullEs}</p>
              <p className="text-xs italic text-ink-muted">{pickText(activeSyntax.translation, lang)}</p>
              <p className="pt-1 text-xs leading-relaxed text-ink-subtle">{pickText(activeSyntax.tip, lang)}</p>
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
      </section>

      {/* Pillar 1D: Full-width Regular Conjugation Endings Matrix */}
      <section className="studio-frame overflow-hidden p-5 sm:p-6">
        <div className="flex flex-col items-center justify-between gap-4 text-center md:flex-row md:items-end md:text-left">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-subtle">
              <Table2 className="h-3.5 w-3.5 text-vice-pink" aria-hidden="true" />
              <span>{t.guide.endingsEyebrow}</span>
            </div>
            <h2 className="font-display text-lg font-bold tracking-tight text-ink sm:text-xl">
              {t.guide.endingsTitle}
            </h2>
            <p className="text-xs leading-relaxed text-ink-muted sm:text-[13px]">{t.guide.endingsSubtitle}</p>
          </div>

          <div className="flex flex-wrap justify-center gap-1.5">
            {CONJUGATION_GROUPS.map((group, idx) => {
              const active = idx === conjugationIndex;
              return (
                <button
                  key={group.tenseLabel}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setConjugationIndex(idx)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-all ${
                    active
                      ? 'border-ink bg-ink text-white shadow-xs'
                      : 'border-hairline bg-canvas text-ink-muted hover:border-hairline-strong hover:text-ink'
                  }`}
                >
                  <span>{group.tenseLabel}</span>
                  <span className={`font-mono text-[9.5px] ${active ? 'text-zinc-300' : 'text-ink-subtle'}`}>
                    {group.level}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div key={activeConjugation.tenseLabel} className="studio-enter mt-5">
          <div className="overflow-x-auto rounded-2xl border border-hairline">
            <table className="w-full text-xs sm:text-[13px]">
              <thead className="border-b border-hairline bg-canvas font-mono text-[10px] uppercase tracking-[0.14em] text-ink-subtle">
                <tr>
                  <th className="px-4 py-2.5 text-left">{t.guide.personColumn}</th>
                  <th className="px-4 py-2.5 text-center text-vice-orange-deep">-AR</th>
                  <th className="px-4 py-2.5 text-center text-vice-pink-deep">-ER</th>
                  <th className="px-4 py-2.5 text-center text-vice-violet-deep">-IR</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-soft bg-white font-mono">
                {activeConjugation.persons.map((person, rowIdx) => (
                  <tr key={person} className="transition-colors hover:bg-canvas/70">
                    <td className="px-4 py-2.5 text-left font-sans font-medium text-ink-muted">{person}</td>
                    <td className="px-4 py-2.5 text-center font-semibold text-ink">{activeConjugation.ar[rowIdx]}</td>
                    <td className="px-4 py-2.5 text-center font-semibold text-ink">{activeConjugation.er[rowIdx]}</td>
                    <td className="px-4 py-2.5 text-center font-semibold text-ink">{activeConjugation.ir[rowIdx]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <p className="mt-3.5 text-center text-xs leading-relaxed text-ink-muted md:text-left">
            {pickText(activeConjugation.note, lang)}
          </p>
        </div>
      </section>

      {/* Pillar 1E: Full-width Balanced 3x2 Grid of Everyday A1-A2 Periphrases */}
      <section className="studio-frame relative overflow-hidden p-5 sm:p-6">
        <LiquidInkBackdrop subtle />
        <div className="relative z-10">
          <div className="text-center md:text-left">
            <div className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-subtle">
              <Sparkles className="h-3.5 w-3.5 text-vice-orange" aria-hidden="true" />
              <span>{t.guide.periphrasisEyebrow}</span>
            </div>
            <h2 className="mt-1 font-display text-lg font-bold tracking-tight text-ink sm:text-xl">
              {t.guide.periphrasisTitle}
            </h2>
          </div>

          <div className="mt-5 grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {PERIPHRASIS_CARDS.map((card) => (
              <article
                key={card.formulaEs}
                className="studio-interactive-row flex flex-col justify-between rounded-2xl border border-hairline bg-white/95 p-4 text-left"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold text-ink">{card.formulaEs}</span>
                    <span className="shrink-0 rounded border border-hairline bg-canvas px-1.5 py-0.5 font-mono text-[9.5px] font-semibold text-ink-subtle">
                      {card.level}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-ink-muted">{pickText(card.meaning, lang)}</p>
                  <div className="mt-3 rounded-xl border border-hairline bg-canvas px-3 py-2.5">
                    <p className="text-xs font-semibold text-ink sm:text-[13px]">{card.exampleEs}</p>
                    <p className="mt-0.5 text-[11px] italic text-ink-subtle">{pickText(card.translation, lang)}</p>
                  </div>
                </div>
                <div className="mt-3">
                  <AudioPlayer
                    spanishText={card.exampleEs}
                    isOwner={isOwner}
                    onError={(msg) => onNotify(msg, 'error')}
                  />
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
