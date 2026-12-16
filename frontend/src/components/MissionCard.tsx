import { useState } from 'react';
import { CheckCircle2, ChevronDown, ChevronUp, Circle, Flag, Loader2, RotateCcw, UserRound } from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import type { MascotState, RoleplayScenarioDto } from '../types/api';
import { LuciaNudgeBubble } from './LuciaNudgeBubble';
import { MascotAvatar } from './MascotAvatar';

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
        <div className="flex items-start gap-4 sm:items-center">
          {/* Anchored animated mascot */}
          <div className="shrink-0">
            <MascotAvatar state={mascotState} audioLevel={audioLevel} compact />
          </div>

          {/* Scenario metadata + primary actions */}
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-[#6B7280]">
                <span>{t.mission.eyebrow}</span>
                <span className="text-[#D4D4D8]">/</span>
                <span className="truncate text-[#18181B]">{topicTitle}</span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={onReset}
                  className="studio-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{t.mission.changeTopic}</span>
                </button>

                {!hasSummary && (
                  <button
                    type="button"
                    onClick={onFinish}
                    disabled={finishing || sendingTurn}
                    className="studio-btn-primary inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs"
                  >
                    {finishing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Flag className="h-3.5 w-3.5" />}
                    <span>{t.mission.finishAndReport}</span>
                  </button>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-base font-bold tracking-tight text-[#09090B] sm:text-lg">
                {scenario.scenarioTitlePl}
              </h2>
              <span className="inline-flex items-center gap-1 rounded-full border border-[#E4E4E7] bg-[#FAFAFA] px-2.5 py-0.5 text-[11px] font-medium text-[#18181B]">
                <UserRound className="h-3 w-3 text-[#EC4899]" />
                <span>{scenario.aiRole}</span>
              </span>
            </div>

            <p className="hidden text-xs leading-relaxed text-[#52525B] sm:block">{scenario.settingPl}</p>

            {/* Compact mobile toggle for full setting description so chat keeps maximum vertical space */}
            <button
              type="button"
              onClick={() => setMobileDetailsOpen((prev) => !prev)}
              className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider text-[#6B7280] sm:hidden"
            >
              <span>{mobileDetailsOpen ? t.mission.hideSetting : t.mission.showSetting}</span>
              {mobileDetailsOpen ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
            </button>
            {mobileDetailsOpen && (
              <p className="text-xs leading-relaxed text-[#52525B] sm:hidden">{scenario.settingPl}</p>
            )}

            <LuciaNudgeBubble message={nudgeMessage} reserveSpace={!hasSummary} />
          </div>
        </div>

        {/* Pinned 3-goal mission strip */}
        <div className="mt-3 border-t border-[#F4F4F5] pt-3">
          <div className="mb-2 flex items-center justify-between">
            <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#6B7280]">
              {t.mission.goalsHeading}
            </span>
            <span className="font-mono text-[10px] font-semibold text-[#09090B]">
              {completedCount} / {totalGoals}
            </span>
          </div>

          <ul className="grid gap-2 sm:grid-cols-3">
            {scenario.goalsPl.map((goal, index) => {
              const isCompleted = completedGoalIndexes.includes(index);
              return (
                <li
                  key={index}
                  className={`studio-interactive-row flex items-start gap-2 rounded-xl border px-3 py-2 text-xs leading-snug ${
                    isCompleted
                      ? 'border-[#8B5CF6]/35 bg-[#8B5CF6]/[0.06] text-[#09090B]'
                      : 'border-[#E4E4E7] bg-[#FAFAFA] text-[#18181B]'
                  }`}
                >
                  {isCompleted ? (
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#8B5CF6]" />
                  ) : (
                    <Circle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#A1A1AA]" />
                  )}
                  <span className={isCompleted ? 'line-through decoration-[#8B5CF6]/60 text-[#52525B]' : ''}>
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
