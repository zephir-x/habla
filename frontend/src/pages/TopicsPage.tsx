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
import { CollapsibleSection } from '../components/CollapsibleSection';
import type { NotificationVariant } from '../components/NotificationDock';
import { PaginationBar } from '../components/PaginationBar';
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

// Full-width viewport-locked curriculum manager with pinned PDF dropzone, smooth accordions, and per-group pagination.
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
              status.statusMessage || `Import zakończony — zapisano tematów: ${status.importedTopicsCount}.`,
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
        statusMessage: 'Zadanie przyjęte — przygotowanie analizy pliku...',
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
    <div className="studio-frame vice-hairline-top flex h-full min-h-0 w-full flex-col overflow-hidden">
      {/* Pinned top curriculum header + compact PDF dropzone & live progress */}
      <header className="shrink-0 border-b border-[#E4E4E7] bg-white px-4 py-4 sm:px-6 sm:py-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex items-center gap-2 font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[#6B7280]">
              <span>MATERIAŁY WŁAŚCICIELA</span>
              <span className="text-[#D4D4D8]">/</span>
              <span className="text-[#09090B]">{topics.length} TEMATÓW</span>
            </div>
            <h1 className="mt-1 font-display text-xl font-bold tracking-tight text-[#09090B] sm:text-2xl">
              Import i katalog notatek PDF
            </h1>
            <p className="mt-0.5 text-xs leading-relaxed text-[#52525B]">
              Wgraj plik PDF (do 15 MB). Zapis przyrostowy, korekta językowa i idempotentne wznawianie działają w tle.
            </p>
          </div>

          {/* Compact horizontal drag & drop upload bar */}
          <div
            onDragOver={(event) => {
              event.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-dashed px-4 py-3 transition-colors lg:min-w-[380px] ${
              isDragging
                ? 'border-[#EC4899] bg-[#EC4899]/5'
                : 'border-[#E4E4E7] bg-[#FAFAFA] hover:border-[#D4D4D8]'
            }`}
          >
            <div className="flex items-center gap-2.5">
              <UploadCloud className="h-5 w-5 shrink-0 text-[#52525B]" />
              <div>
                <div className="text-xs font-semibold text-[#09090B]">Upuść plik PDF tutaj</div>
                <div className="font-mono text-[10px] uppercase tracking-wider text-[#6B7280]">MAX 15 MB</div>
              </div>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,application/pdf"
              onChange={handleFileChange}
              className="hidden"
            />

            <button
              type="button"
              disabled={uploading || isJobRunning}
              onClick={() => fileInputRef.current?.click()}
              className="studio-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs"
            >
              {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileText className="h-3.5 w-3.5" />}
              <span>{uploading ? 'Wysyłanie...' : 'Wybierz PDF'}</span>
            </button>
          </div>
        </div>

        {/* Live background job progress strip inside pinned header */}
        {activeJob && (
          <div className="studio-enter mt-3.5 rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] px-4 py-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="inline-flex items-center gap-2 font-medium text-[#09090B]">
                {isJobRunning && <Loader2 className="h-3.5 w-3.5 animate-spin text-[#EC4899]" />}
                {activeJob.status === 'Completed' && <CheckCircle2 className="h-3.5 w-3.5 text-[#8B5CF6]" />}
                {activeJob.status === 'Failed' && <AlertCircle className="h-3.5 w-3.5 text-[#EC4899]" />}
                <span>{formatJobHeadline(activeJob)}</span>
              </div>

              <span className="font-mono text-[11px] font-semibold text-[#09090B]">{progressPercent}%</span>
            </div>

            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#E4E4E7]">
              <div
                className={`h-full transition-all duration-500 ${
                  activeJob.status === 'Failed' ? 'bg-[#EC4899]' : 'vice-gradient-flow'
                }`}
                style={{ width: `${progressPercent}%` }}
              />
            </div>

            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <span className={isRetryNotice ? 'font-medium text-[#C2410C]' : 'text-[#52525B]'}>
                {activeJob.statusMessage ??
                  (activeJob.currentItem ? `Bieżąca partia: ${activeJob.currentItem}` : 'Oczekiwanie na status...')}
              </span>
              <span className="font-mono text-[#6B7280]">
                Zapisano: {activeJob.importedTopicsCount}
                {activeJob.skippedTopicsCount > 0 ? ` • Pominięto: ${activeJob.skippedTopicsCount}` : ''}
              </span>
            </div>
          </div>
        )}
      </header>

      {/* Independently scrollable grouped topics list with subtle bottom Vice fade edge */}
      <div className="relative flex flex-1 min-h-0 flex-col overflow-hidden">
        <section className="studio-scroll flex-1 min-h-0 overflow-y-auto bg-[#FAFAFA]/60 px-4 py-4 pb-8 sm:px-6 sm:py-5 sm:pb-8">
          <div className="space-y-3">
            {sourceGroups.map((group) => {
              const expanded = isGroupExpanded(group);
              const isConfirmingGroup = confirmDeleteSource === group.sourceName;
              const isDeletingGroup = deletingSource === group.sourceName;
              const totalPages = Math.max(1, Math.ceil(group.topics.length / TOPICS_PER_PAGE));
              const currentPage = Math.min(groupPages[group.key] ?? 1, totalPages);
              const pageStart = (currentPage - 1) * TOPICS_PER_PAGE;
              const visibleTopics = group.topics.slice(pageStart, pageStart + TOPICS_PER_PAGE);

              return (
                <div
                  key={group.key}
                  className="overflow-hidden rounded-2xl border border-[#E4E4E7] bg-white shadow-[0_2px_10px_-6px_rgba(9,9,11,0.1)]"
                >
                  <div className="studio-interactive-row flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                    <button
                      type="button"
                      onClick={() => toggleGroup(group)}
                      className="flex flex-1 items-center gap-3 text-left"
                    >
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] text-[#09090B]">
                        <FolderOpen className="h-4 w-4" />
                      </div>
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-display text-sm font-bold text-[#09090B]">{group.sourceName}</span>
                          {group.levels.map((level) => (
                            <span
                              key={level}
                              className="rounded border border-[#E4E4E7] bg-[#FAFAFA] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#09090B]"
                            >
                              {level}
                            </span>
                          ))}
                          {!group.isDemoSeed && (
                            <span className="rounded-full bg-[#09090B] px-2 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wider text-white">
                              Właściciel
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 font-mono text-[11px] text-[#6B7280]">
                          {group.topics.length} tematów · {group.totalVocabulary} zwrotów łącznie
                        </div>
                      </div>
                    </button>

                    <div className="flex items-center gap-1.5">
                      {!group.isDemoSeed &&
                        (isConfirmingGroup ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => void handleConfirmDeleteSource(group.sourceName)}
                              disabled={isDeletingGroup}
                              className="inline-flex items-center gap-1 rounded-xl bg-[#EC4899] px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#DB2777] disabled:opacity-45"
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
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmDeleteId(null);
                              setConfirmDeleteSource(group.sourceName);
                            }}
                            disabled={isDeletingGroup || isJobRunning}
                            aria-label={`Usuń wszystkie tematy z pliku ${group.sourceName}`}
                            className="studio-btn-danger inline-flex items-center gap-1 px-3 py-1.5 text-xs"
                          >
                            {isDeletingGroup ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Trash2 className="h-3.5 w-3.5" />
                            )}
                            <span>Usuń grupę</span>
                          </button>
                        ))}

                      <button
                        type="button"
                        onClick={() => toggleGroup(group)}
                        aria-label={expanded ? 'Zwiń grupę tematów' : 'Rozwiń grupę tematów'}
                        className="studio-btn-secondary p-1.5"
                      >
                        <ChevronDown
                          className={`h-4 w-4 transition-transform duration-300 ${expanded ? 'rotate-180' : ''}`}
                        />
                      </button>
                    </div>
                  </div>

                  <CollapsibleSection isOpen={expanded} showBottomFade>
                    <div className="divide-y divide-[#F4F4F5] border-t border-[#E4E4E7] bg-[#FAFAFA]/40">
                      {visibleTopics.map((topic) => {
                        const isTopicExpanded = expandedTopicId === topic.id;
                        const isConfirming = confirmDeleteId === topic.id;

                        return (
                          <div key={topic.id} className="bg-white/95">
                            <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 transition-colors hover:bg-[#FAFAFA]">
                              <button
                                type="button"
                                onClick={() => setExpandedTopicId(isTopicExpanded ? null : topic.id)}
                                className="flex flex-1 items-center gap-3 text-left"
                              >
                                <span className="rounded border border-[#E4E4E7] bg-[#FAFAFA] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#18181B]">
                                  {topic.level}
                                </span>
                                <div>
                                  <div className="text-sm font-medium text-[#09090B]">{topic.title}</div>
                                  <div className="mt-0.5 font-mono text-[11px] text-[#6B7280]">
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
                                        className="inline-flex items-center gap-1 rounded-xl bg-[#EC4899] px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#DB2777] disabled:opacity-45"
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
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setConfirmDeleteSource(null);
                                        setConfirmDeleteId(topic.id);
                                      }}
                                      disabled={deletingId === topic.id}
                                      aria-label={`Usuń temat ${topic.title}`}
                                      className="studio-btn-danger inline-flex items-center gap-1 px-3 py-1.5 text-xs"
                                    >
                                      {deletingId === topic.id ? (
                                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                      ) : (
                                        <Trash2 className="h-3.5 w-3.5" />
                                      )}
                                      <span>Usuń</span>
                                    </button>
                                  ))}

                                <button
                                  type="button"
                                  onClick={() => setExpandedTopicId(isTopicExpanded ? null : topic.id)}
                                  aria-label="Rozwiń szczegóły tematu"
                                  className="studio-btn-secondary p-1.5"
                                >
                                  <ChevronDown
                                    className={`h-4 w-4 transition-transform duration-300 ${
                                      isTopicExpanded ? 'rotate-180' : ''
                                    }`}
                                  />
                                </button>
                              </div>
                            </div>

                            <CollapsibleSection isOpen={isTopicExpanded} showBottomFade>
                              <div className="space-y-4 border-t border-[#E4E4E7] bg-[#FAFAFA] px-5 py-4 pb-5">
                                <div>
                                  <div className="mb-2 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#6B7280]">
                                    ZAKRES GRAMATYCZNY
                                  </div>
                                  <div className="flex flex-wrap gap-1.5">
                                    {topic.grammarFocus.map((grammar, idx) => (
                                      <span
                                        key={idx}
                                        className="rounded-lg border border-[#E4E4E7] bg-white px-2.5 py-1 text-xs font-medium text-[#09090B]"
                                      >
                                        {grammar}
                                      </span>
                                    ))}
                                  </div>
                                </div>

                                <div>
                                  <div className="mb-2 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#6B7280]">
                                    SŁOWNICTWO I ZWROTY ({topic.vocabulary.length})
                                  </div>
                                  <div className="grid gap-1.5 sm:grid-cols-2">
                                    {topic.vocabulary.map((item, idx) => (
                                      <div
                                        key={idx}
                                        className="flex items-center justify-between gap-2 rounded-lg border border-[#E4E4E7] bg-white px-3 py-2 text-xs"
                                      >
                                        <span className="font-medium text-[#09090B]">{item.es}</span>
                                        <span className="text-right text-[#6B7280]">{item.pl}</span>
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
          </div>
        </section>

        <div
          className="studio-scroll-fade-bottom pointer-events-none absolute right-0 bottom-0 left-0 h-7"
          aria-hidden="true"
        />
      </div>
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
    return `Import zakończony — zapisano tematów: ${job.importedTopicsCount}`;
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

  return 'Zadanie w kolejce — przygotowanie pliku...';
}
