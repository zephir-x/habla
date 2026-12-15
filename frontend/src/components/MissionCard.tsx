import { CheckCircle2, Circle, UserRound } from 'lucide-react';
import type { MascotState, RoleplayScenarioDto } from '../types/api';
import { MascotAvatar } from './MascotAvatar';

interface MissionCardProps {
  scenario: RoleplayScenarioDto;
  topicTitle: string;
  completedGoalIndexes: number[];
  mascotState: MascotState;
  audioLevel: number;
}

// Displays active Roleplay persona, setting, mascot state, and live 3-goal mission checklist.
export function MissionCard({
  scenario,
  topicTitle,
  completedGoalIndexes,
  mascotState,
  audioLevel,
}: MissionCardProps) {
  const completedCount = completedGoalIndexes.length;
  const totalGoals = scenario.goalsPl.length;

  return (
    <section className="overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-sm vice-hairline-top">
      <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-[#6B7280]">
              SCENARIUSZ
            </span>
            <span className="text-[#D4D4D8]">/</span>
            <span className="font-mono text-[11px] uppercase tracking-wider text-[#6B7280]">{topicTitle}</span>
          </div>

          <h2 className="text-lg font-semibold tracking-tight text-[#09090B]">{scenario.scenarioTitlePl}</h2>
          <p className="max-w-2xl text-sm leading-relaxed text-[#52525B]">{scenario.settingPl}</p>

          <div className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E7EB] bg-[#FAFAFA] px-3 py-1 text-xs font-medium text-[#18181B]">
            <UserRound className="h-3.5 w-3.5 text-[#6B7280]" />
            <span>Rozmówca: {scenario.aiRole}</span>
          </div>
        </div>

        <div className="flex shrink-0 justify-center sm:justify-end">
          <MascotAvatar state={mascotState} audioLevel={audioLevel} size="md" />
        </div>
      </div>

      <div className="border-t border-[#E5E7EB] bg-[#FAFAFA]/70 px-5 py-3.5">
        <div className="mb-2.5 flex items-center justify-between">
          <span className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-[#6B7280]">
            CELE MISJI
          </span>
          <span className="font-mono text-[11px] font-medium text-[#18181B]">
            {completedCount} / {totalGoals}
          </span>
        </div>

        <ul className="grid gap-2 sm:grid-cols-3">
          {scenario.goalsPl.map((goal, index) => {
            const isCompleted = completedGoalIndexes.includes(index);
            return (
              <li
                key={index}
                className={`flex items-start gap-2 rounded-xl border px-3 py-2 text-xs leading-snug transition-colors ${
                  isCompleted
                    ? 'border-emerald-200 bg-emerald-50/70 text-emerald-950'
                    : 'border-[#E5E7EB] bg-white text-[#27272A]'
                }`}
              >
                {isCompleted ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                ) : (
                  <Circle className="mt-0.5 h-4 w-4 shrink-0 text-[#D4D4D8]" />
                )}
                <span className={isCompleted ? 'line-through decoration-emerald-400/70' : ''}>{goal}</span>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
