import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Search, Shuffle, X } from 'lucide-react';
import { useHasFinePointer } from '../hooks/useHasFinePointer';
import { useI18n } from '../i18n/I18nContext';
import type { TopicDto } from '../types/api';

interface TopicSelectProps {
  id: string;
  topics: TopicDto[];
  value: string;
  onChange: (nextValue: string) => void;
  disabled?: boolean;
}

interface SelectOption {
  value: string;
  label: string;
  level?: string;
  isDemo?: boolean;
  vocabCount?: number;
  isRandom?: boolean;
}

interface MenuPosition {
  top: number;
  left: number;
  width: number;
  listMaxHeight: number;
}

// Custom portaled DOM dropdown replacing native <select> with studio styling, search filter, and stacking-safe z-index layering.
export function TopicSelect({ id, topics, value, onChange, disabled = false }: TopicSelectProps) {
  const { t } = useI18n();
  const hasFinePointer = useHasFinePointer();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const [menuPos, setMenuPos] = useState<MenuPosition | null>(null);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const allOptions = useMemo<SelectOption[]>(() => {
    const base: SelectOption[] = [
      {
        value: 'random',
        label: t.topicSelect.randomLabel,
        isRandom: true,
      },
    ];

    for (const topic of topics) {
      base.push({
        value: String(topic.id),
        label: topic.title,
        level: topic.level,
        isDemo: topic.isDemoSeed,
        vocabCount: topic.vocabulary.length,
      });
    }

    return base;
  }, [t.topicSelect.randomLabel, topics]);

  const filteredOptions = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) {
      return allOptions;
    }

    return allOptions.filter(
      (opt) =>
        opt.isRandom ||
        opt.label.toLowerCase().includes(normalized) ||
        (opt.level && opt.level.toLowerCase().includes(normalized)),
    );
  }, [allOptions, query]);

  const selectedOption = useMemo(
    () => allOptions.find((opt) => opt.value === value) ?? allOptions[0],
    [allOptions, value],
  );

  const updateMenuPosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) {
      return;
    }
    const rect = trigger.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom - 16;
    const listMaxHeight = Math.max(150, Math.min(256, spaceBelow - 52));
    setMenuPos({
      top: rect.bottom + 6,
      left: Math.max(8, Math.min(rect.left, window.innerWidth - rect.width - 8)),
      width: Math.min(rect.width, window.innerWidth - 16),
      listMaxHeight,
    });
  }, []);

  useLayoutEffect(() => {
    if (!open) {
      return;
    }
    updateMenuPosition();
  }, [open, updateMenuPosition]);

  useEffect(() => {
    if (!open) {
      return;
    }

    const handleOutsideClick = (event: MouseEvent) => {
      const target = event.target as Node;
      const inTrigger = rootRef.current?.contains(target) ?? false;
      const inMenu = menuRef.current?.contains(target) ?? false;
      if (!inTrigger && !inMenu) {
        setOpen(false);
      }
    };

    const handleGlobalKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };

    const handleReposition = () => {
      updateMenuPosition();
    };

    document.addEventListener('mousedown', handleOutsideClick);
    window.addEventListener('keydown', handleGlobalKey);
    window.addEventListener('scroll', handleReposition, true);
    window.addEventListener('resize', handleReposition);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      window.removeEventListener('keydown', handleGlobalKey);
      window.removeEventListener('scroll', handleReposition, true);
      window.removeEventListener('resize', handleReposition);
    };
  }, [open, updateMenuPosition]);

  // Auto-focus search only on desktop pointers so mobile phones do not immediately cover the dropdown with the OS keyboard.
  useEffect(() => {
    if (open && hasFinePointer && topics.length > 8) {
      window.setTimeout(() => searchInputRef.current?.focus(), 30);
    }
  }, [hasFinePointer, open, topics.length]);

  const toggleDropdown = () => {
    if (disabled) {
      return;
    }
    setQuery('');
    const currentIdx = allOptions.findIndex((opt) => opt.value === value);
    setHighlightedIndex(currentIdx >= 0 ? currentIdx : 0);
    setOpen((prev) => !prev);
  };

  const selectOption = (optionValue: string) => {
    onChange(optionValue);
    setOpen(false);
    setQuery('');
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (!open) {
      if (event.key === 'Enter' || event.key === 'ArrowDown' || event.key === ' ') {
        event.preventDefault();
        toggleDropdown();
      }
      return;
    }

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setHighlightedIndex((prev) => (prev + 1) % Math.max(1, filteredOptions.length));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setHighlightedIndex((prev) => (prev - 1 + Math.max(1, filteredOptions.length)) % Math.max(1, filteredOptions.length));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const target = filteredOptions[highlightedIndex];
      if (target) {
        selectOption(target.value);
      }
    } else if (event.key === 'Escape') {
      event.preventDefault();
      setOpen(false);
    }
  };

  const dropdownPortal =
    open && menuPos
      ? createPortal(
          <div
            ref={menuRef}
            className="studio-enter fixed z-[90] overflow-hidden rounded-2xl border border-[#D4D4D8] bg-white shadow-[0_24px_52px_-16px_rgba(9,9,11,0.34)]"
            style={{
              top: `${menuPos.top}px`,
              left: `${menuPos.left}px`,
              width: `${menuPos.width}px`,
            }}
            role="listbox"
            aria-labelledby={id}
          >
            {topics.length > 8 && (
              <div className="flex items-center gap-2 border-b border-[#F4F4F5] bg-[#FAFAFA] px-3 py-2">
                <Search className="h-3.5 w-3.5 shrink-0 text-[#6B7280]" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={query}
                  onChange={(event) => {
                    setQuery(event.target.value);
                    setHighlightedIndex(0);
                  }}
                  onKeyDown={handleKeyDown}
                  placeholder={t.topicSelect.searchPlaceholder}
                  className="w-full min-w-0 bg-transparent text-xs text-[#09090B] outline-none placeholder:text-[#9CA3AF]"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery('');
                      setHighlightedIndex(0);
                      searchInputRef.current?.focus();
                    }}
                    aria-label={t.topicSelect.clearSearchAria}
                    className="rounded p-0.5 text-[#6B7280] hover:text-[#09090B]"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>
            )}

            <div
              className="studio-scroll overflow-y-auto bg-white p-1.5"
              style={{ maxHeight: `${menuPos.listMaxHeight}px` }}
            >
              {filteredOptions.length === 0 ? (
                <div className="px-3 py-4 text-center text-xs text-[#6B7280]">{t.topicSelect.noMatches}</div>
              ) : (
                filteredOptions.map((option, idx) => {
                  const isSelected = option.value === value;
                  const isHighlighted = idx === highlightedIndex;

                  return (
                    <button
                      key={option.value}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onMouseEnter={() => setHighlightedIndex(idx)}
                      onClick={() => selectOption(option.value)}
                      className={`flex w-full items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-left text-xs transition-colors duration-200 ${
                        isSelected
                          ? 'bg-[#09090B] text-white'
                          : isHighlighted
                            ? 'bg-[#FAFAFA] text-[#09090B] shadow-[inset_2px_0_0_#EC4899]'
                            : 'text-[#18181B] hover:bg-[#FAFAFA]'
                      }`}
                    >
                      <span className="flex min-w-0 flex-1 items-center gap-2">
                        {option.isRandom ? (
                          <Shuffle className={`h-3.5 w-3.5 shrink-0 ${isSelected ? 'text-[#EC4899]' : 'text-[#6B7280]'}`} />
                        ) : (
                          <span
                            className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                              isSelected
                                ? 'bg-zinc-800 text-zinc-100'
                                : 'border border-[#E4E4E7] bg-white text-[#18181B]'
                            }`}
                          >
                            {option.level}
                          </span>
                        )}

                        <span className="truncate font-medium">{option.label}</span>

                        {option.isDemo && (
                          <span
                            className={`shrink-0 rounded-full px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wider ${
                              isSelected
                                ? 'bg-zinc-800 text-zinc-300'
                                : 'border border-[#E4E4E7] bg-[#FAFAFA] text-[#6B7280]'
                            }`}
                          >
                            {t.topicSelect.demoTag}
                          </span>
                        )}
                      </span>

                      <span className="flex shrink-0 items-center gap-2">
                        {option.vocabCount !== undefined && (
                          <span
                            className={`font-mono text-[10px] ${
                              isSelected ? 'text-zinc-400' : 'text-[#9CA3AF]'
                            }`}
                          >
                            {option.vocabCount}
                          </span>
                        )}
                        {isSelected && <Check className="h-3.5 w-3.5 text-[#EC4899]" />}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>,
          document.body,
        )
      : null;

  return (
    <div ref={rootRef} className="relative w-full min-w-0">
      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        aria-expanded={open}
        aria-haspopup="listbox"
        disabled={disabled}
        onClick={toggleDropdown}
        onKeyDown={handleKeyDown}
        className={`flex w-full min-w-0 items-center justify-between gap-2.5 rounded-xl border bg-white px-3.5 py-2.5 text-left text-sm transition-all duration-300 outline-none disabled:cursor-not-allowed disabled:opacity-50 ${
          open
            ? 'border-[#09090B] shadow-[0_0_0_3px_rgba(236,72,153,0.12)]'
            : 'border-[#E4E4E7] hover:border-[#A1A1AA]'
        }`}
      >
        <span className="flex min-w-0 flex-1 items-center gap-2">
          {selectedOption.isRandom ? (
            <Shuffle className="h-3.5 w-3.5 shrink-0 text-[#EC4899]" />
          ) : (
            <span className="shrink-0 rounded border border-[#E4E4E7] bg-[#FAFAFA] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#09090B]">
              {selectedOption.level}
            </span>
          )}
          <span className="truncate font-medium text-[#09090B]">{selectedOption.label}</span>
          {selectedOption.isDemo && (
            <span className="shrink-0 rounded-full border border-[#E4E4E7] bg-[#FAFAFA] px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wider text-[#6B7280]">
              {t.topicSelect.demoTag}
            </span>
          )}
        </span>

        <ChevronDown
          className={`h-4 w-4 shrink-0 text-[#52525B] transition-transform duration-300 ${open ? 'rotate-180 text-[#09090B]' : ''}`}
        />
      </button>

      {dropdownPortal}
    </div>
  );
}
