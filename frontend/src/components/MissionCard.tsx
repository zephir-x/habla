import { useState } from 'react';
import { CheckCircle2, ChevronDown, ChevronUp, Circle, Flag, Loader2, RotateCcw, UserRound } from 'lucide-react';
import type { MascotState, RoleplayScenarioDto } from '../types/api';
import { MascotAvatar } from './MascotAvatar';

interface MissionCardProps {
  scenario: RoleplayScenarioDto;
  topicTitle: string;
  completedGoalIndexes: number[];
  mascotState: MascotState;
  audioLevel: number;
  hasSummary: boolean;
  finishing: boolean;
  sendingTurn: boolean;
  onReset: () => void;
  onFinish: () => void;
}

// Pinned Roleplay studio stage keeping mascot, scenario details, actions, and 3 mission goals anchored above chat.
export function MissionCard({
  scenario,
  topicTitle,
  completedGoalIndexes,
  mascotState,
  audioLevel,
  hasSummary,
  finishing,
  sendingTurn,
  onReset,
  onFinish,
}: MissionCardProps) {
  const [mobileDetailsOpen, setMobileDetailsOpen] = useState(false);
  const completedCount = completedGoalIndexes.length;
  const totalGoals = scenario.goalsPl.length;

  return (
    <section className="relative shrink-0 overflow-hidden border-b border-[#E4E4E7] bg-white">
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
                <span>ROLEPLAY</span>
                <span className="text-[#D4D4D8]">/</span>
                <span className="truncate text-[#18181B]">{topicTitle}</span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={onReset}
                  className="studio-ghost-btn inline-flex items-center gap-1.5 rounded-lg border border-[#E4E4E7] bg-white px-2.5 py-1.5 text-xs font-medium text-[#52525B] hover:text-[#09090B]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Zmień temat</span>
                </button>

                {!hasSummary && (
                  <button
                    type="button"
                    onClick={onFinish}
                    disabled={finishing || sendingTurn}
                    className="studio-droplet-btn inline-flex items-center gap-1.5 rounded-lg bg-[#09090B] px-3 py-1.5 text-xs font-medium text-white disabled:opacity-45"
                  >
                    {finishing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Flag className="h-3.5 w-3.5" />}
                    <span>Zakończ i raport</span>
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
              <span>{mobileDetailsOpen ? 'Ukryj opis' : 'Opis sytuacji'}</span>
              {mobileDetailsOpen ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
            </button>
            {mobileDetailsOpen && (
              <p className="text-xs leading-relaxed text-[#52525B] sm:hidden">{scenario.settingPl}</p>
            )}
          </div>
        </div>

        {/* Pinned 3-goal mission strip */}
        <div className="mt-3 border-t border-[#F4F4F5] pt-3">
          <div className="mb-2 flex items-center justify-between">
            <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#6B7280]">
              CELE MISJI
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
                      ? 'border-emerald-200 bg-emerald-50/75 text-emerald-950'
                      : 'border-[#E4E4E7] bg-[#FAFAFA] text-[#18181B]'
                  }`}
                >
                  {isCompleted ? (
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                  ) : (
                    <Circle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#A1A1AA]" />
                  )}
                  <span className={isCompleted ? 'line-through decoration-emerald-400/70' : ''}>{goal}</span>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </section>
  );
}
