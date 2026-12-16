import { useI18n } from '../i18n/I18nContext';
import type { TopicDto } from '../types/api';

interface TopicScopePreviewProps {
  topic: TopicDto | null;
  emptyHint: string;
}

// Fixed-height editorial grammar scope preview displaying full readable grammar entries without ellipsis truncation.
export function TopicScopePreview({ topic, emptyHint }: TopicScopePreviewProps) {
  const { t } = useI18n();

  return (
    <div className="relative h-[112px] overflow-hidden rounded-xl border border-[#E4E4E7] bg-white">
      {topic ? (
        <div className="flex h-full flex-col">
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[#F4F4F5] px-3.5 py-2 font-mono text-[10px] uppercase tracking-wider text-[#6B7280]">
            <span>{t.topicScope.header}</span>
            <span>{t.topicScope.stats(topic.grammarFocus.length, topic.vocabulary.length)}</span>
          </div>

          <ul className="studio-scroll flex-1 space-y-1.5 overflow-y-auto px-3.5 py-2">
            {topic.grammarFocus.map((item, idx) => (
              <li key={idx} className="flex items-start gap-2 text-xs leading-snug text-[#18181B]">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full vice-gradient-bg" aria-hidden="true" />
                <span className="font-medium">{item}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <div className="flex h-full items-center px-4">
          <p className="text-xs leading-relaxed text-[#52525B]">{emptyHint}</p>
        </div>
      )}
    </div>
  );
}
