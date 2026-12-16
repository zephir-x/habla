import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileText,
  FolderOpen,
  Loader2,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { api, getFriendlyErrorMessage } from '../api/client';
import type { PdfImportJobStatusDto, TopicDto } from '../types/api';

interface TopicsPageProps {
  topics: TopicDto[];
  isActive: boolean;
  onRefreshTopics: () => Promise<void>;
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

// Owner-only curriculum manager with live incremental PDF progress, source-file grouping, and 2-step delete controls.
export function TopicsPage({ topics, isActive, onRefreshTopics }: TopicsPageProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [activeJob, setActiveJob] = useState<PdfImportJobStatusDto | null>(null);
  const [expandedTopicId, setExpandedTopicId] = useState<number | null>(null);
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [confirmDeleteSource, setConfirmDeleteSource] = useState<string | null>(null);
  const [deletingSource, setDeletingSource] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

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
          } else if (status.status === 'Failed') {
            stopPolling();
            sessionStorage.removeItem(ACTIVE_JOB_STORAGE_KEY);
            setError(status.error || 'Import pliku PDF zakończył się błędem.');
            if (status.importedTopicsCount > 0) {
              await onRefreshTopics();
            }
          }
        } catch (err) {
          stopPolling();
          sessionStorage.removeItem(ACTIVE_JOB_STORAGE_KEY);
          setError(getFriendlyErrorMessage(err));
        }
      };

      void pollOnce();
      pollIntervalRef.current = window.setInterval(() => {
        void pollOnce();
      }, 2000);
    },
    [onRefreshTopics, stopPolling],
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

    setError(null);
    if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
      setError('Obsługiwane są wyłącznie pliki w formacie PDF.');
      return;
    }

    if (file.size > MAX_PDF_BYTES) {
      setError('Plik PDF przekracza maksymalny rozmiar 15 MB.');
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
      setError(getFriendlyErrorMessage(err));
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
    setError(null);
    try {
      await api.deleteTopic(topic.id);
      if (expandedTopicId === topic.id) {
        setExpandedTopicId(null);
      }
      await onRefreshTopics();
    } catch (err) {
      setError(getFriendlyErrorMessage(err));
    } finally {
      setDeletingId(null);
    }
  };

  const handleConfirmDeleteSource = async (sourceName: string) => {
    setDeletingSource(sourceName);
    setConfirmDeleteSource(null);
    setError(null);
    try {
      await api.deleteTopicsBySource(sourceName);
      setExpandedTopicId(null);
      await onRefreshTopics();
    } catch (err) {
      setError(getFriendlyErrorMessage(err));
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

  const isJobRunning = activeJob?.status === 'Queued' || activeJob?.status === 'Processing';
  const progressPercent = computeProgressPercent(activeJob);
  const isRetryNotice = Boolean(
    activeJob?.statusMessage &&
      (activeJob.statusMessage.toLowerCase().includes('ponawiam') ||
        activeJob.statusMessage.toLowerCase().includes('przeciążenie') ||
        activeJob.statusMessage.toLowerCase().includes('limit')),
  );

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      {/* Drag & drop PDF ingestion card */}
      <section className="overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white p-6 shadow-sm vice-hairline-top">
        <div className="mb-1 font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-[#6B7280]">
          MATERIAŁY WŁAŚCICIELA / SANITYZACJA PDF
        </div>
        <h1 className="text-xl font-semibold tracking-tight text-[#09090B]">Import notatek PDF</h1>
        <p className="mt-1 text-sm text-[#52525B]">
          Wgraj notatki z nauki (do 15 MB). Backend analizuje strukturę lekcji, dzieli treść na lekkie partie,
          zapisuje tematy przyrostowo oraz koryguje akcenty, rodzajniki i gramatykę hiszpańską.
        </p>

        <div
          onDragOver={(event) => {
            event.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={`mt-5 flex flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-8 text-center transition-colors ${
            isDragging
              ? 'border-[#EC4899] bg-[#EC4899]/5'
              : 'border-[#E5E7EB] bg-[#FAFAFA] hover:border-[#D4D4D8]'
          }`}
        >
          <UploadCloud className="h-7 w-7 text-[#52525B]" />
          <p className="mt-2.5 text-sm font-medium text-[#09090B]">Przeciągnij i upuść plik PDF tutaj</p>
          <p className="mt-1 font-mono text-[11px] uppercase tracking-wider text-[#6B7280]">
            MAKSYMALNIE 15 MB • ZAPIS PRZYROSTOWY I WZNAWIANIE W TLE
          </p>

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
            className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#09090B] px-4 py-2 text-xs font-medium text-white hover:bg-[#18181B] disabled:opacity-45"
          >
            {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileText className="h-3.5 w-3.5" />}
            <span>{uploading ? 'Wysyłanie...' : 'Wybierz plik PDF'}</span>
          </button>
        </div>

        {/* Live background job progress bar */}
        {activeJob && (
          <div className="mt-4 rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="inline-flex items-center gap-2 font-medium text-[#09090B]">
                {isJobRunning && <Loader2 className="h-4 w-4 animate-spin text-[#EC4899]" />}
                {activeJob.status === 'Completed' && <CheckCircle2 className="h-4 w-4 text-emerald-600" />}
                {activeJob.status === 'Failed' && <AlertCircle className="h-4 w-4 text-rose-600" />}
                <span>{formatJobHeadline(activeJob)}</span>
              </div>

              <span className="font-mono text-[11px] font-semibold text-[#18181B]">{progressPercent}%</span>
            </div>

            <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[#E5E7EB]">
              <div
                className={`h-full transition-all duration-500 ${
                  activeJob.status === 'Failed' ? 'bg-rose-500' : 'vice-gradient-bg'
                }`}
                style={{ width: `${progressPercent}%` }}
              />
            </div>

            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <span className={isRetryNotice ? 'font-medium text-amber-700' : 'text-[#52525B]'}>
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

        {error && (
          <div className="mt-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}
      </section>

      {/* Curriculum topic groups by source file */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-mono text-xs font-semibold uppercase tracking-[0.14em] text-[#6B7280]">
            DOSTĘPNE MATERIAŁY ({topics.length} TEMATÓW)
          </h2>
        </div>

        <div className="space-y-3">
          {sourceGroups.map((group) => {
            const expanded = isGroupExpanded(group);
            const isConfirmingGroup = confirmDeleteSource === group.sourceName;
            const isDeletingGroup = deletingSource === group.sourceName;

            return (
              <div key={group.key} className="overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                  <button
                    type="button"
                    onClick={() => toggleGroup(group)}
                    className="flex flex-1 items-center gap-3 text-left"
                  >
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] text-[#18181B]">
                      <FolderOpen className="h-4 w-4" />
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-[#09090B]">{group.sourceName}</span>
                        {group.levels.map((level) => (
                          <span
                            key={level}
                            className="rounded-md border border-[#E5E7EB] bg-[#FAFAFA] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#18181B]"
                          >
                            {level}
                          </span>
                        ))}
                        {!group.isDemoSeed && (
                          <span className="rounded-full px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider vice-pill-border text-[#09090B]">
                            Właściciel
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 font-mono text-[11px] text-[#6B7280]">
                        {group.topics.length} tematów • {group.totalVocabulary} zwrotów łącznie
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
                            className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-rose-700 disabled:opacity-45"
                          >
                            {isDeletingGroup && <Loader2 className="h-3 w-3 animate-spin" />}
                            <span>Potwierdź ({group.topics.length})</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteSource(null)}
                            className="rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-xs font-medium text-[#52525B] hover:bg-[#FAFAFA] hover:text-[#09090B]"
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
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-medium text-rose-700 transition-colors hover:bg-rose-50 disabled:opacity-45"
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
                      className="rounded-lg border border-[#E5E7EB] bg-[#FAFAFA] p-1.5 text-[#52525B] hover:text-[#09090B]"
                    >
                      {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                {expanded && (
                  <div className="divide-y divide-[#E5E7EB] border-t border-[#E5E7EB] bg-[#FAFAFA]/40">
                    {group.topics.map((topic) => {
                      const isTopicExpanded = expandedTopicId === topic.id;
                      const isConfirming = confirmDeleteId === topic.id;

                      return (
                        <div key={topic.id} className="bg-white/80">
                          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
                            <button
                              type="button"
                              onClick={() => setExpandedTopicId(isTopicExpanded ? null : topic.id)}
                              className="flex flex-1 items-center gap-3 text-left"
                            >
                              <span className="rounded-md border border-[#E5E7EB] bg-[#FAFAFA] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#18181B]">
                                {topic.level}
                              </span>
                              <div>
                                <div className="text-sm font-medium text-[#09090B]">{topic.title}</div>
                                <div className="mt-0.5 font-mono text-[11px] text-[#6B7280]">
                                  {topic.grammarFocus.length} zagadnień gramatycznych • {topic.vocabulary.length} zwrotów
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
                                      className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-rose-700 disabled:opacity-45"
                                    >
                                      {deletingId === topic.id && <Loader2 className="h-3 w-3 animate-spin" />}
                                      <span>Potwierdź</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteId(null)}
                                      className="rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-xs font-medium text-[#52525B] hover:bg-[#FAFAFA] hover:text-[#09090B]"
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
                                    className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-medium text-rose-700 transition-colors hover:bg-rose-50 disabled:opacity-45"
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
                                className="rounded-lg border border-[#E5E7EB] bg-[#FAFAFA] p-1.5 text-[#52525B] hover:text-[#09090B]"
                              >
                                {isTopicExpanded ? (
                                  <ChevronUp className="h-4 w-4" />
                                ) : (
                                  <ChevronDown className="h-4 w-4" />
                                )}
                              </button>
                            </div>
                          </div>

                          {isTopicExpanded && (
                            <div className="space-y-4 border-t border-[#E5E7EB] bg-[#FAFAFA]/70 px-5 py-4">
                              <div>
                                <div className="mb-2 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#6B7280]">
                                  ZAKRES GRAMATYCZNY
                                </div>
                                <div className="flex flex-wrap gap-1.5">
                                  {topic.grammarFocus.map((grammar, idx) => (
                                    <span
                                      key={idx}
                                      className="rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1 text-xs font-medium text-[#18181B]"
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
                                      className="flex items-center justify-between gap-2 rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-xs"
                                    >
                                      <span className="font-medium text-[#09090B]">{item.es}</span>
                                      <span className="text-right text-[#6B7280]">{item.pl}</span>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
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
