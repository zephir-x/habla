import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  FileText,
  FolderOpen,
  Loader2,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { api, getFriendlyErrorMessage } from '../api/client';
import { AnimatedEllipsisText } from '../components/AnimatedEllipsisText';
import { CollapsibleSection } from '../components/CollapsibleSection';
import { LiquidInkBackdrop } from '../components/LiquidInkBackdrop';
import type { NotificationVariant } from '../components/NotificationDock';
import { PaginationBar } from '../components/PaginationBar';
import { StudioMetaBadge } from '../components/StudioMetaBadge';
import { InfoHint, StudioTooltip } from '../components/StudioTooltip';
import { useHasFinePointer } from '../hooks/useHasFinePointer';
import type { PdfImportJobStatusDto, TopicDto } from '../types/api';

interface TopicsPageProps {
  topics: TopicDto[];
  isActive: boolean;
  onRefreshTopics: () => Promise<void>;
  onNotify: (message: string, variant?: NotificationVariant) => void;
}

interface SourceTopicGroup {
  key: string;
  sourceName: string;
  isDemoSeed: boolean;
  levels: string[];
  totalVocabulary: number;
  topics: TopicDto[];
}

const MAX_PDF_BYTES = 15 * 1024 * 1024;
const ACTIVE_JOB_STORAGE_KEY = 'habla_active_pdf_job_v1';
const TOPICS_PER_PAGE = 10;

// Open-canvas curriculum manager with transparent page header, liquid-ink PDF dropzone card, smooth accordions, and per-group pagination.
export function TopicsPage({ topics, isActive, onRefreshTopics, onNotify }: TopicsPageProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [activeJob, setActiveJob] = useState<PdfImportJobStatusDto | null>(null);
  const [expandedTopicId, setExpandedTopicId] = useState<number | null>(null);
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});
  const [groupPages, setGroupPages] = useState<Record<string, number>>({});
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [confirmDeleteSource, setConfirmDeleteSource] = useState<string | null>(null);
  const [deletingSource, setDeletingSource] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const pollIntervalRef = useRef<number | null>(null);
  const lastImportedCountRef = useRef(0);
  const wasActiveRef = useRef(isActive);
  const hasFinePointer = useHasFinePointer();

  const sourceGroups = useMemo<SourceTopicGroup[]>(() => {
    const groupMap = new Map<string, SourceTopicGroup>();

    for (const topic of topics) {
      const key = topic.isDemoSeed ? '__demo__' : `owner:${topic.sourceName}`;
      let group = groupMap.get(key);
      if (!group) {
        group = {
          key,
          sourceName: topic.isDemoSeed ? 'Materiały demonstracyjne (Demo)' : topic.sourceName,
          isDemoSeed: topic.isDemoSeed,
          levels: [],
          totalVocabulary: 0,
          topics: [],
        };
        groupMap.set(key, group);
      }

      group.topics.push(topic);
      group.totalVocabulary += topic.vocabulary.length;
      if (!group.levels.includes(topic.level)) {
        group.levels.push(topic.level);
      }
    }

    return Array.from(groupMap.values()).sort((a, b) => {
      if (a.isDemoSeed !== b.isDemoSeed) {
        return a.isDemoSeed ? 1 : -1;
      }
      return a.sourceName.localeCompare(b.sourceName, 'pl');
    });
  }, [topics]);

  const stopPolling = useCallback(() => {
    if (pollIntervalRef.current !== null) {
      window.clearInterval(pollIntervalRef.current);
      pollIntervalRef.current = null;
    }
  }, []);

  const startPollingJob = useCallback(
    (jobId: string) => {
      stopPolling();
      lastImportedCountRef.current = 0;

      const pollOnce = async () => {
        try {
          const status = await api.getImportJobStatus(jobId);
          setActiveJob(status);

          if (status.importedTopicsCount > lastImportedCountRef.current) {
            lastImportedCountRef.current = status.importedTopicsCount;
            void onRefreshTopics();
          }

          if (status.status === 'Completed') {
            stopPolling();
            sessionStorage.removeItem(ACTIVE_JOB_STORAGE_KEY);
            await onRefreshTopics();
            onNotify(
              status.statusMessage || `Import zakończony - zapisano tematów: ${status.importedTopicsCount}.`,
              'success',
            );
          } else if (status.status === 'Failed') {
            stopPolling();
            sessionStorage.removeItem(ACTIVE_JOB_STORAGE_KEY);
            onNotify(status.error || 'Import pliku PDF zakończył się błędem.', 'error');
            if (status.importedTopicsCount > 0) {
              await onRefreshTopics();
            }
          }
        } catch (err) {
          stopPolling();
          sessionStorage.removeItem(ACTIVE_JOB_STORAGE_KEY);
          onNotify(getFriendlyErrorMessage(err), 'error');
        }
      };

      void pollOnce();
      pollIntervalRef.current = window.setInterval(() => {
        void pollOnce();
      }, 2000);
    },
    [onNotify, onRefreshTopics, stopPolling],
  );

  // Resume polling an in-progress PDF job if the page was reloaded.
  useEffect(() => {
    try {
      const savedJobId = sessionStorage.getItem(ACTIVE_JOB_STORAGE_KEY);
      if (savedJobId) {
        startPollingJob(savedJobId);
      }
    } catch {
      // Ignore storage access errors cleanly.
    }

    return () => {
      stopPolling();
    };
  }, [startPollingJob, stopPolling]);

  // Silently refresh topics list when returning to this tab without disturbing an active import job.
  useEffect(() => {
    if (isActive && !wasActiveRef.current) {
      void onRefreshTopics();
    }
    wasActiveRef.current = isActive;
  }, [isActive, onRefreshTopics]);

  const handleSelectedFile = async (file: File | undefined) => {
    if (!file) {
      return;
    }

    if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
      onNotify('Obsługiwane są wyłącznie pliki w formacie PDF.', 'warning');
      return;
    }

    if (file.size > MAX_PDF_BYTES) {
      onNotify('Plik PDF przekracza maksymalny rozmiar 15 MB.', 'warning');
      return;
    }

    setUploading(true);
    setActiveJob(null);
    try {
      const accepted = await api.importTopicPdf(file);
      try {
        sessionStorage.setItem(ACTIVE_JOB_STORAGE_KEY, accepted.jobId);
      } catch {
        // Ignore storage write errors cleanly.
      }
      setActiveJob({
        jobId: accepted.jobId,
        status: 'Queued',
        phase: 'Queued',
        processedChunks: 0,
        totalChunks: 0,
        importedTopicsCount: 0,
        skippedTopicsCount: 0,
        currentItem: null,
        statusMessage: 'Zadanie przyjęte - przygotowanie analizy pliku...',
        error: null,
      });
      startPollingJob(accepted.jobId);
    } catch (err) {
      onNotify(getFriendlyErrorMessage(err), 'error');
    } finally {
      setUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer.files[0];
    void handleSelectedFile(file);
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    void handleSelectedFile(file);
  };

  const handleConfirmDeleteTopic = async (topic: TopicDto) => {
    setDeletingId(topic.id);
    setConfirmDeleteId(null);
    try {
      await api.deleteTopic(topic.id);
      if (expandedTopicId === topic.id) {
        setExpandedTopicId(null);
      }
      await onRefreshTopics();
      onNotify(`Usunięto temat „${topic.title}”.`, 'info');
    } catch (err) {
      onNotify(getFriendlyErrorMessage(err), 'error');
    } finally {
      setDeletingId(null);
    }
  };

  const handleConfirmDeleteSource = async (sourceName: string) => {
    setDeletingSource(sourceName);
    setConfirmDeleteSource(null);
    try {
      const response = await api.deleteTopicsBySource(sourceName);
      setExpandedTopicId(null);
      await onRefreshTopics();
      onNotify(`Usunięto grupę „${sourceName}” (${response.deletedCount} tematów).`, 'info');
    } catch (err) {
      onNotify(getFriendlyErrorMessage(err), 'error');
    } finally {
      setDeletingSource(null);
    }
  };

  const isGroupExpanded = (group: SourceTopicGroup): boolean => {
    if (group.key in expandedGroups) {
      return expandedGroups[group.key];
    }
    return group.topics.length <= 12;
  };

  const toggleGroup = (group: SourceTopicGroup) => {
    const currentlyExpanded = isGroupExpanded(group);
    setExpandedGroups((prev) => ({
      ...prev,
      [group.key]: !currentlyExpanded,
    }));
  };

  const setGroupPage = (groupKey: string, nextPage: number) => {
    setExpandedTopicId(null);
    setGroupPages((prev) => ({
      ...prev,
      [groupKey]: nextPage,
    }));
  };

  const isJobRunning = activeJob?.status === 'Queued' || activeJob?.status === 'Processing';
  const progressPercent = computeProgressPercent(activeJob);
  const isRetryNotice = Boolean(
    activeJob?.statusMessage &&
      (activeJob.statusMessage.toLowerCase().includes('ponawiam') ||
        activeJob.statusMessage.toLowerCase().includes('przeciążenie') ||
        activeJob.statusMessage.toLowerCase().includes('limit')),
  );

  return (
    <div className="space-y-6">
      {/* Open editorial header directly over static background pattern */}
      <header className="flex flex-col items-center space-y-2 text-center md:items-start md:text-left">
        <div className="flex w-full flex-wrap items-center justify-center gap-2 md:justify-between">
          <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-subtle sm:text-[11px]">
            TWOJA BAZA MATERIAŁÓW
          </span>
          <StudioMetaBadge label="KATALOG" value={`${topics.length} TEMATÓW`} />
        </div>
        <h1 className="font-display text-xl font-bold tracking-tight text-ink sm:text-3xl">
          Notatki PDF i Twój zakres nauki
        </h1>
        <div className="h-0.5 w-16 rounded-full vice-gradient-flow" aria-hidden="true" />
      </header>

      {/* Standalone grainy-aurora PDF dropzone & live background import progress card */}
      <section className="studio-frame relative p-4 sm:p-6">
        <LiquidInkBackdrop topAccent />

        <div className="relative z-10 flex flex-col items-center gap-4 text-center lg:flex-row lg:items-center lg:justify-between lg:text-left">
          <div className="max-w-lg space-y-1">
            <div className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-subtle">
              <span>DODAJ NOWE NOTATKI</span>
              <InfoHint
                heading="Jak działa import PDF"
                content="Habla najpierw wyciąga tekst z PDF-a bez ciężkiego OCR-a, dzieli go na spójne tematy, czyści literówki z notatek i zapisuje czysty sylabus w SQLite (bez RAG-a). Możesz bezpiecznie przerwać i wznowić - duplikaty są automatycznie pomijane."
                ariaLabel="Więcej informacji o imporcie PDF"
                preferredSide="bottom"
              />
            </div>
            <p className="text-[13px] leading-relaxed text-ink-muted sm:text-sm">
              Wrzuć swoje notatki w PDF (do 15 MB). Habla rozłoży plik na tematy, poprawi literówki z ręcznych zapisków
              i dopisze je do programu - dzięki temu Lucia rozmawia i odpytuje Cię dokładnie z tego, co już znasz.
            </p>
          </div>

          <div
            onDragOver={(event) => {
              event.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={`flex w-full flex-col items-center justify-between gap-3 rounded-xl border-2 border-dashed px-4 py-3.5 transition-colors sm:flex-row lg:w-auto lg:min-w-95 ${
              isDragging
                ? 'border-vice-pink bg-vice-pink/5'
                : 'border-hairline bg-white/85 hover:border-hairline-strong'
            }`}
          >
            <div className="flex items-center gap-2.5 text-left">
              <UploadCloud className="h-5 w-5 shrink-0 text-ink-muted" />
              <div>
                <div className="text-xs font-semibold text-ink">
                  {hasFinePointer ? 'Upuść plik PDF tutaj' : 'Wybierz plik PDF z urządzenia'}
                </div>
                <div className="font-mono text-[10px] uppercase tracking-wider text-ink-subtle">MAX 15 MB</div>
              </div>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,application/pdf"
              aria-label="Wybierz plik PDF do zaimportowania"
              onChange={handleFileChange}
              className="hidden"
            />

            <button
              type="button"
              disabled={uploading || isJobRunning}
              onClick={() => fileInputRef.current?.click()}
              className="studio-btn-primary inline-flex w-full items-center justify-center gap-1.5 px-4 py-2 text-xs sm:w-auto"
            >
              {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileText className="h-3.5 w-3.5" />}
              <span>
                <AnimatedEllipsisText text={uploading ? 'Wysyłanie...' : 'Wybierz PDF'} />
              </span>
            </button>
          </div>
        </div>

        {/* Live background job progress strip */}
        {activeJob && (
          <div className="studio-enter relative z-10 mt-4 rounded-xl border border-hairline bg-white/95 px-4 py-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="inline-flex items-center gap-2 font-medium text-ink">
                {isJobRunning && <Loader2 className="h-3.5 w-3.5 animate-spin text-vice-pink" />}
                {activeJob.status === 'Completed' && <CheckCircle2 className="h-3.5 w-3.5 text-vice-violet" />}
                {activeJob.status === 'Failed' && <AlertCircle className="h-3.5 w-3.5 text-vice-pink" />}
                <span>
                  <AnimatedEllipsisText text={formatJobHeadline(activeJob)} />
                </span>
              </div>

              <span className="font-mono text-[11px] font-semibold text-ink">{progressPercent}%</span>
            </div>

            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-hairline">
              <div
                className={`h-full transition-all duration-500 ${
                  activeJob.status === 'Failed' ? 'bg-vice-pink' : 'vice-gradient-flow'
                }`}
                style={{ width: `${progressPercent}%` }}
              />
            </div>

            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <span className={isRetryNotice ? 'font-medium text-vice-orange-deep' : 'text-ink-muted'}>
                <AnimatedEllipsisText
                  text={
                    activeJob.statusMessage ??
                    (activeJob.currentItem ? `Bieżąca partia: ${activeJob.currentItem}` : 'Oczekiwanie na status...')
                  }
                />
              </span>
              <span className="font-mono text-ink-subtle">
                Zapisano: {activeJob.importedTopicsCount}
                {activeJob.skippedTopicsCount > 0 ? ` • Pominięto: ${activeJob.skippedTopicsCount}` : ''}
              </span>
            </div>
          </div>
        )}
      </section>

      {/* Open-canvas grouped topics cards flowing naturally on full-page scroll */}
      <section className="space-y-3.5">
        {sourceGroups.map((group) => {
          const expanded = isGroupExpanded(group);
          const isConfirmingGroup = confirmDeleteSource === group.sourceName;
          const isDeletingGroup = deletingSource === group.sourceName;
          const totalPages = Math.max(1, Math.ceil(group.topics.length / TOPICS_PER_PAGE));
          const currentPage = Math.min(groupPages[group.key] ?? 1, totalPages);
          const pageStart = (currentPage - 1) * TOPICS_PER_PAGE;
          const visibleTopics = group.topics.slice(pageStart, pageStart + TOPICS_PER_PAGE);

          return (
            <div key={group.key} className="studio-frame overflow-hidden">
              <div className="studio-interactive-row relative flex items-center justify-between gap-2.5 px-3.5 py-3.5 sm:gap-3 sm:px-5 sm:py-4">
                <LiquidInkBackdrop subtle />
                <button
                  type="button"
                  onClick={() => toggleGroup(group)}
                  className="relative z-10 flex min-w-0 flex-1 items-center gap-2.5 text-left sm:gap-3"
                >
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-hairline bg-canvas text-ink">
                    <FolderOpen className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                      <span className="truncate font-display text-sm font-bold text-ink">{group.sourceName}</span>
                      {group.levels.map((level) => (
                        <span
                          key={level}
                          className="shrink-0 rounded border border-hairline bg-canvas px-1.5 py-0.5 font-mono text-[10px] font-semibold text-ink"
                        >
                          {level}
                        </span>
                      ))}
                      {!group.isDemoSeed && (
                        <span className="hidden shrink-0 rounded-full bg-ink px-2 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wider text-white sm:inline-flex">
                          Właściciel
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 font-mono text-[11px] text-ink-subtle">
                      {group.topics.length} tematów · {group.totalVocabulary} zwrotów
                      <span className="hidden sm:inline"> łącznie</span>
                    </div>
                  </div>
                </button>

                <div className="relative z-10 flex shrink-0 items-center gap-1.5">
                  {!group.isDemoSeed && !isConfirmingGroup && (
                    <StudioTooltip content={`Usuń wszystkie tematy z pliku ${group.sourceName}`}>
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmDeleteId(null);
                          setConfirmDeleteSource(group.sourceName);
                        }}
                        disabled={isDeletingGroup || isJobRunning}
                        aria-label={`Usuń wszystkie tematy z pliku ${group.sourceName}`}
                        className="studio-btn-danger inline-flex items-center justify-center gap-1 p-1.5 text-xs sm:px-3 sm:py-1.5"
                      >
                        {isDeletingGroup ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        <span className="hidden sm:inline">Usuń grupę</span>
                      </button>
                    </StudioTooltip>
                  )}

                  {!group.isDemoSeed && isConfirmingGroup && (
                    <div className="hidden items-center gap-1.5 sm:inline-flex">
                      <button
                        type="button"
                        onClick={() => void handleConfirmDeleteSource(group.sourceName)}
                        disabled={isDeletingGroup}
                        className="inline-flex items-center gap-1 rounded-xl bg-vice-pink px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-vice-pink-hover disabled:opacity-45"
                      >
                        {isDeletingGroup && <Loader2 className="h-3 w-3 animate-spin" />}
                        <span>Potwierdź ({group.topics.length})</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteSource(null)}
                        className="studio-btn-secondary px-3 py-1.5 text-xs"
                      >
                        Anuluj
                      </button>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => toggleGroup(group)}
                    aria-label={expanded ? 'Zwiń grupę tematów' : 'Rozwiń grupę tematów'}
                    className="studio-btn-secondary p-1.5"
                  >
                    <ChevronDown
                      className={`h-4 w-4 transition-transform duration-700 ${expanded ? 'rotate-180' : ''}`}
                    />
                  </button>
                </div>
              </div>

              {/* Mobile-friendly full-width inline delete confirmation strip for file group */}
              {!group.isDemoSeed && isConfirmingGroup && (
                <div className="studio-enter flex items-center justify-between gap-2 border-t border-surface-soft bg-canvas px-3.5 py-2.5 sm:hidden">
                  <span className="text-xs font-medium text-ink-muted">Usunąć całą grupę ({group.topics.length})?</span>
                  <div className="inline-flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleConfirmDeleteSource(group.sourceName)}
                      disabled={isDeletingGroup}
                      className="inline-flex items-center gap-1 rounded-xl bg-vice-pink px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-vice-pink-hover disabled:opacity-45"
                    >
                      {isDeletingGroup && <Loader2 className="h-3 w-3 animate-spin" />}
                      <span>Potwierdź</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteSource(null)}
                      className="studio-btn-secondary px-3 py-1.5 text-xs"
                    >
                      Anuluj
                    </button>
                  </div>
                </div>
              )}

              <CollapsibleSection isOpen={expanded} showBottomFade>
                <div className="divide-y divide-surface-soft border-t border-hairline bg-canvas/40">
                  {visibleTopics.map((topic) => {
                    const isTopicExpanded = expandedTopicId === topic.id;
                    const isConfirming = confirmDeleteId === topic.id;

                    return (
                      <div key={topic.id} className="bg-white/95">
                        <div className="flex flex-wrap items-center justify-between gap-2.5 px-4 py-3 transition-colors hover:bg-canvas sm:gap-3 sm:px-5">
                          <button
                            type="button"
                            onClick={() => setExpandedTopicId(isTopicExpanded ? null : topic.id)}
                            className="flex min-w-0 flex-1 items-center gap-2.5 text-left sm:gap-3"
                          >
                            <span className="shrink-0 rounded border border-hairline bg-canvas px-1.5 py-0.5 font-mono text-[10px] font-semibold text-ink-strong">
                              {topic.level}
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="truncate text-sm font-medium text-ink sm:whitespace-normal">
                                {topic.title}
                              </div>
                              <div className="mt-0.5 font-mono text-[11px] text-ink-subtle">
                                {topic.grammarFocus.length} gramatyka · {topic.vocabulary.length} zwrotów
                              </div>
                            </div>
                          </button>

                          <div className="flex items-center gap-1.5">
                            {!topic.isDemoSeed &&
                              (isConfirming ? (
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => void handleConfirmDeleteTopic(topic)}
                                    disabled={deletingId === topic.id}
                                    className="inline-flex items-center gap-1 rounded-xl bg-vice-pink px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-vice-pink-hover disabled:opacity-45"
                                  >
                                    {deletingId === topic.id && <Loader2 className="h-3 w-3 animate-spin" />}
                                    <span>Potwierdź</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(null)}
                                    className="studio-btn-secondary px-3 py-1.5 text-xs"
                                  >
                                    Anuluj
                                  </button>
                                </div>
                              ) : (
                                <StudioTooltip content={`Usuń temat ${topic.title}`}>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setConfirmDeleteSource(null);
                                      setConfirmDeleteId(topic.id);
                                    }}
                                    disabled={deletingId === topic.id}
                                    aria-label={`Usuń temat ${topic.title}`}
                                    className="studio-btn-danger inline-flex items-center justify-center gap-1 p-1.5 text-xs sm:px-3 sm:py-1.5"
                                  >
                                    {deletingId === topic.id ? (
                                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                                    ) : (
                                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                    )}
                                    <span className="hidden sm:inline">Usuń</span>
                                  </button>
                                </StudioTooltip>
                              ))}

                            <button
                              type="button"
                              onClick={() => setExpandedTopicId(isTopicExpanded ? null : topic.id)}
                              aria-label="Rozwiń szczegóły tematu"
                              className="studio-btn-secondary p-1.5"
                            >
                              <ChevronDown
                                className={`h-4 w-4 transition-transform duration-700 ${
                                  isTopicExpanded ? 'rotate-180' : ''
                                }`}
                              />
                            </button>
                          </div>
                        </div>

                        <CollapsibleSection isOpen={isTopicExpanded} showBottomFade>
                          <div className="space-y-4 border-t border-hairline bg-canvas px-5 py-4 pb-5">
                            <div>
                              <div className="mb-2 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-subtle">
                                ZAKRES GRAMATYCZNY
                              </div>
                              <div className="flex flex-wrap gap-1.5">
                                {topic.grammarFocus.map((grammar, idx) => (
                                  <span
                                    key={idx}
                                    className="rounded-lg border border-hairline bg-white px-2.5 py-1 text-xs font-medium text-ink"
                                  >
                                    {grammar}
                                  </span>
                                ))}
                              </div>
                            </div>

                            <div>
                              <div className="mb-2 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-subtle">
                                SŁOWNICTWO I ZWROTY ({topic.vocabulary.length})
                              </div>
                              <div className="grid gap-1.5 sm:grid-cols-2">
                                {topic.vocabulary.map((item, idx) => (
                                  <div
                                    key={idx}
                                    className="flex items-center justify-between gap-2 rounded-lg border border-hairline bg-white px-3 py-2 text-xs"
                                  >
                                    <span className="font-medium text-ink">{item.es}</span>
                                    <span className="text-right text-ink-subtle">{item.pl}</span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          </div>
                        </CollapsibleSection>
                      </div>
                    );
                  })}

                  {group.topics.length > TOPICS_PER_PAGE && (
                    <div className="bg-white">
                      <PaginationBar
                        currentPage={currentPage}
                        totalItems={group.topics.length}
                        pageSize={TOPICS_PER_PAGE}
                        onPageChange={(page) => setGroupPage(group.key, page)}
                        compact
                      />
                    </div>
                  )}
                </div>
              </CollapsibleSection>
            </div>
          );
        })}
      </section>
    </div>
  );
}

function computeProgressPercent(job: PdfImportJobStatusDto | null): number {
  if (!job) {
    return 0;
  }

  if (job.status === 'Completed') {
    return 100;
  }

  if (job.phase === 'Finalizing') {
    return 98;
  }

  if (job.totalChunks > 0) {
    const ratio = job.processedChunks / job.totalChunks;
    return Math.min(96, Math.max(4, Math.round(4 + ratio * 92)));
  }

  if (job.phase === 'Analyzing') {
    return 4;
  }

  return 2;
}

function formatJobHeadline(job: PdfImportJobStatusDto): string {
  if (job.status === 'Completed') {
    return `Import zakończony - zapisano tematów: ${job.importedTopicsCount}`;
  }

  if (job.status === 'Failed') {
    return job.importedTopicsCount > 0
      ? `Import przerwany częściowo (zapisano: ${job.importedTopicsCount})`
      : 'Import nie powiódł się';
  }

  if (job.phase === 'Analyzing') {
    return 'Analiza struktury i ekstrakcja tekstu z PDF...';
  }

  if (job.phase === 'Finalizing') {
    return 'Aktualizacja profilu gramatycznego...';
  }

  if (job.totalChunks > 0) {
    return `Przetwarzanie partii: ${job.processedChunks} / ${job.totalChunks}`;
  }

  return 'Zadanie w kolejce - przygotowanie pliku...';
}
