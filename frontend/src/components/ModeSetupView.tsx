import type { ReactNode } from 'react';
import { Loader2, Shuffle } from 'lucide-react';
import type { TopicDto } from '../types/api';
import { AnimatedEllipsisText } from './AnimatedEllipsisText';
import { LiquidInkBackdrop } from './LiquidInkBackdrop';
import { MascotAvatar } from './MascotAvatar';
import { StudioMetaBadge } from './StudioMetaBadge';
import { TopicScopePreview } from './TopicScopePreview';
import { TopicSelect } from './TopicSelect';

interface SetupProtocolStep {
  num: string;
  title: string;
  desc: string;
}

interface ModeSetupViewProps {
  viewKey: string;
  selectId: string;
  eyebrow: string;
  title: string;
  badgeLabel: string;
  badgeValue: string | number;
  intro: string;
  topicLabel: string;
  emptyScopeHint: string;
  levelLabel: string;
  randomModeLabel: string;
  startButton: string;
  startingButton: string;
  startIcon: ReactNode;
  luciaHint: string;
  steps: readonly SetupProtocolStep[];
  topics: TopicDto[];
  selectedTopicId: string;
  selectedTopic: TopicDto | null;
  starting: boolean;
  startDisabled: boolean;
  onSelectTopic: (nextId: string) => void;
  onStart: () => void;
}

// Shared open-canvas setup launchpad used by both Rozmowa and Trening (DRY header, topic deck, Lucia stage, and 3-step strip).
export function ModeSetupView({
  viewKey,
  selectId,
  eyebrow,
  title,
  badgeLabel,
  badgeValue,
  intro,
  topicLabel,
  emptyScopeHint,
  levelLabel,
  randomModeLabel,
  startButton,
  startingButton,
  startIcon,
  luciaHint,
  steps,
  topics,
  selectedTopicId,
  selectedTopic,
  starting,
  startDisabled,
  onSelectTopic,
  onStart,
}: ModeSetupViewProps) {
  return (
    <div key={viewKey} className="studio-blur-reveal space-y-5 sm:space-y-6">
      {/* Open editorial header directly over static background pattern (centered on mobile) */}
      <header className="flex flex-col items-center space-y-2 text-center md:items-start md:text-left">
        <div className="flex w-full flex-wrap items-center justify-center gap-2 md:justify-between">
          <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-subtle sm:text-[11px]">
            {eyebrow}
          </span>
          <StudioMetaBadge label={badgeLabel} value={badgeValue} />
        </div>
        <h1 className="font-display text-xl font-bold tracking-tight text-ink sm:text-3xl">{title}</h1>
        <div className="h-0.5 w-16 rounded-full vice-gradient-flow" aria-hidden="true" />
      </header>

      {/* Top equal-height hero cards floating over open canvas with grainy Vice aurora mist */}
      <div className="grid gap-4 sm:gap-5 lg:grid-cols-12 lg:items-stretch">
        <div className="studio-frame relative flex min-w-0 flex-col justify-between gap-4 p-4 sm:p-6 lg:col-span-7">
          <LiquidInkBackdrop topAccent />

          <div className="relative z-10 space-y-3.5 sm:space-y-4">
            <p className="text-center text-[13px] leading-relaxed text-ink-muted md:text-left sm:text-sm">{intro}</p>

            <div className="space-y-2">
              <label
                htmlFor={selectId}
                className="block text-center font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-subtle md:text-left"
              >
                {topicLabel}
              </label>

              <TopicSelect
                id={selectId}
                topics={topics}
                value={selectedTopicId}
                onChange={onSelectTopic}
                disabled={starting}
              />
            </div>

            <TopicScopePreview topic={selectedTopic} emptyHint={emptyScopeHint} />
          </div>

          <div className="relative z-10 flex flex-col items-center gap-3 border-t border-hairline pt-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-1 items-center justify-center">
              <span className="inline-flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-[0.15em] text-ink-muted">
                <span>{selectedTopic ? levelLabel : randomModeLabel}</span>
                <span
                  className="inline-block h-3.5 w-px rotate-22 bg-linear-to-b from-transparent via-ink-icon to-transparent"
                  aria-hidden="true"
                />
                <span className="vice-gradient-text-flow">{selectedTopic ? selectedTopic.level : 'A1–A2'}</span>
              </span>
            </div>

            <button
              type="button"
              onClick={onStart}
              disabled={startDisabled}
              className="studio-btn-primary inline-flex w-full shrink-0 items-center justify-center gap-2 px-6 py-2.5 text-sm sm:w-auto"
            >
              {starting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : selectedTopicId === 'random' ? (
                <Shuffle className="h-4 w-4" />
              ) : (
                startIcon
              )}
              <span>
                <AnimatedEllipsisText text={starting ? startingButton : startButton} />
              </span>
            </button>
          </div>
        </div>

        {/* Right equal-height Lucia visual stage with locked vertical alignment */}
        <div className="studio-frame relative flex min-w-0 flex-col items-center justify-center p-5 text-center sm:p-6 lg:col-span-5">
          <LiquidInkBackdrop topAccent />
          <div className="relative z-10 flex flex-col items-center">
            <MascotAvatar state={starting ? 'thinking' : 'idle'} />
            <div className="habla-wordmark mt-3 pr-1 text-2xl leading-none select-none">Lucia</div>
            <p className="mt-2 flex min-h-9.5 max-w-xs items-center justify-center text-xs leading-relaxed text-ink-muted">
              <AnimatedEllipsisText text={luciaHint} />
            </p>
          </div>
        </div>
      </div>

      {/* Balanced 3-column protocol cards floating on the open canvas */}
      <div className="grid gap-3.5 sm:grid-cols-3 sm:gap-4">
        {steps.map((step) => (
          <div
            key={step.num}
            className="studio-frame studio-interactive-row relative flex flex-col justify-between p-4 text-center sm:p-6 sm:text-left"
          >
            <LiquidInkBackdrop subtle />
            <div className="relative z-10 flex items-center justify-center gap-2 sm:justify-between">
              <span className="h-px flex-1 bg-surface-soft sm:hidden" aria-hidden="true" />
              <span className="font-mono text-xs font-semibold tracking-[0.16em] vice-gradient-text">{step.num}</span>
              <span className="h-px flex-1 bg-surface-soft" aria-hidden="true" />
            </div>
            <div className="relative z-10 mt-3 sm:mt-4">
              <div className="font-display text-sm font-semibold text-ink sm:text-base">{step.title}</div>
              <p className="mt-1.5 text-xs leading-relaxed text-ink-muted">{step.desc}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
