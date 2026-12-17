import { useState } from 'react';
import { CheckCircle2, ChevronDown, ChevronUp, Circle, Flag, Loader2, RotateCcw, UserRound } from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import type { MascotState, RoleplayScenarioDto } from '../types/api';
import { LuciaNudgeBubble } from './LuciaNudgeBubble';
import { MascotAvatar } from './MascotAvatar';
import { InfoHint, StudioTooltip } from './StudioTooltip';

interface MissionCardProps {
  scenario: RoleplayScenarioDto;
  topicTitle: string;
  completedGoalIndexes: number[];
  mascotState: MascotState;
  audioLevel: number;
  nudgeMessage?: string | null;
  hasSummary: boolean;
  finishing: boolean;
  sendingTurn: boolean;
  onReset: () => void;
  onFinish: () => void;
}

// Standalone open-canvas Roleplay stage displaying mascot, scenario details, actions, and 3 mission goals above chat without overlap.
export function MissionCard({
  scenario,
  topicTitle,
  completedGoalIndexes,
  mascotState,
  audioLevel,
  nudgeMessage = null,
  hasSummary,
  finishing,
  sendingTurn,
  onReset,
  onFinish,
}: MissionCardProps) {
  const { t } = useI18n();
  const [mobileDetailsOpen, setMobileDetailsOpen] = useState(false);
  const completedCount = completedGoalIndexes.length;
  const totalGoals = scenario.goalsPl.length;

  return (
    <section className="studio-frame vice-hairline-top overflow-hidden">
      {/* Subtle diffused Vice halo anchored softly behind the mascot zone */}
      <div
        className="studio-ambient-orb pointer-events-none absolute -top-12 -left-10 h-44 w-44 rounded-full"
        aria-hidden="true"
      />

      <div className="relative z-10 px-4 py-3.5 sm:px-6 sm:py-4">
        {/* Compact mobile-first utility bar keeping topic and actions uncrushed above centered Lucia */}
        <div className="mb-3 flex items-center justify-between gap-2 border-b border-surface-soft pb-2.5 sm:hidden">
          <div className="min-w-0 truncate font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-ink-strong">
            {topicTitle}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <StudioTooltip content={t.mission.changeTopic} preferredSide="bottom">
              <button
                type="button"
                onClick={onReset}
                aria-label={t.mission.changeTopic}
                className="studio-btn-secondary inline-flex items-center justify-center p-2 text-xs"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </StudioTooltip>

            {!hasSummary && (
              <button
                type="button"
                onClick={onFinish}
                disabled={finishing || sendingTurn}
                className="studio-btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px]"
              >
                {finishing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Flag className="h-3.5 w-3.5" />}
                <span>{t.mission.finishAndReport}</span>
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-col items-center gap-3 text-center sm:flex-row sm:items-center sm:gap-4 sm:text-left">
          {/* Anchored animated mascot */}
          <div className="shrink-0">
            <MascotAvatar state={mascotState} audioLevel={audioLevel} compact />
          </div>

          {/* Scenario metadata + desktop primary actions */}
          <div className="min-w-0 w-full flex-1 space-y-1.5">
            <div className="hidden flex-wrap items-center justify-between gap-2 sm:flex">
              <div className="flex min-w-0 flex-wrap items-center gap-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-ink-subtle">
                <span>{t.mission.eyebrow}</span>
                <span className="text-hairline-strong">/</span>
                <span className="truncate text-ink-strong">{topicTitle}</span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={onReset}
                  className="studio-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>{t.mission.changeTopic}</span>
                </button>

                {!hasSummary && (
                  <StudioTooltip content={t.tooltips.finishReportBody} preferredSide="bottom">
                    <button
                      type="button"
                      onClick={onFinish}
                      disabled={finishing || sendingTurn}
                      className="studio-btn-primary inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs"
                    >
                      {finishing ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <Flag className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      <span>{t.mission.finishAndReport}</span>
                    </button>
                  </StudioTooltip>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
              <h1 className="font-display text-base font-bold tracking-tight text-ink sm:text-lg">
                {scenario.scenarioTitlePl}
              </h1>
              <span className="inline-flex items-center gap-1 rounded-full border border-hairline bg-canvas px-2.5 py-0.5 text-[11px] font-medium text-ink-strong">
                <UserRound className="h-3 w-3 text-vice-pink" aria-hidden="true" />
                <span>{scenario.aiRole}</span>
              </span>
            </div>

            <p className="hidden text-xs leading-relaxed text-ink-muted sm:block">{scenario.settingPl}</p>

            {/* Compact mobile toggle for full setting description so chat keeps maximum vertical space */}
            <div className="flex flex-col items-center sm:hidden">
              <button
                type="button"
                onClick={() => setMobileDetailsOpen((prev) => !prev)}
                className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider text-ink-subtle"
              >
                <span>{mobileDetailsOpen ? t.mission.hideSetting : t.mission.showSetting}</span>
                {mobileDetailsOpen ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
              </button>
              {mobileDetailsOpen && (
                <p className="mt-1.5 max-w-md text-xs leading-relaxed text-ink-muted">{scenario.settingPl}</p>
              )}
            </div>

            <LuciaNudgeBubble message={nudgeMessage} centered reserveSpace={!hasSummary} />
          </div>
        </div>

        {/* Pinned 3-goal mission strip */}
        <div className="mt-3 border-t border-surface-soft pt-3">
          <div className="mb-2 flex items-center justify-between">
            <div className="inline-flex items-center gap-1">
              <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-subtle">
                {t.mission.goalsHeading}
              </span>
              <InfoHint
                heading={t.tooltips.missionGoalsHeading}
                content={t.tooltips.missionGoalsBody}
                ariaLabel={t.a11y.moreInfoAria(t.mission.goalsHeading)}
                preferredSide="top"
              />
            </div>
            <span className="font-mono text-[10px] font-semibold text-ink tabular-nums">
              {completedCount} / {totalGoals}
            </span>
          </div>

          <ul className="grid gap-1.5 sm:grid-cols-3 sm:gap-2">
            {scenario.goalsPl.map((goal, index) => {
              const isCompleted = completedGoalIndexes.includes(index);
              return (
                <li
                  key={index}
                  className={`studio-interactive-row flex items-start gap-2 rounded-xl border px-3 py-2 text-left text-xs leading-snug ${
                    isCompleted
                      ? 'border-vice-violet/35 bg-vice-violet/6 text-ink'
                      : 'border-hairline bg-canvas text-ink-strong'
                  }`}
                >
                  {isCompleted ? (
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-vice-violet" />
                  ) : (
                    <Circle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-icon" />
                  )}
                  <span className={isCompleted ? 'line-through decoration-vice-violet/60 text-ink-muted' : ''}>
                    {goal}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </section>
  );
}
