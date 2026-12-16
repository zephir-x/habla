import { useCallback, useEffect, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileText,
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

const MAX_PDF_BYTES = 15 * 1024 * 1024;
const ACTIVE_JOB_STORAGE_KEY = 'habla_active_pdf_job_v1';

// Owner-only curriculum manager with background PDF polling, tab-return silent refresh, and 2-step delete confirmation.
export function TopicsPage({ topics, isActive, onRefreshTopics }: TopicsPageProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [activeJob, setActiveJob] = useState<PdfImportJobStatusDto | null>(null);
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const pollIntervalRef = useRef<number | null>(null);
  const wasActiveRef = useRef(isActive);

  const stopPolling = useCallback(() => {
    if (pollIntervalRef.current !== null) {
      window.clearInterval(pollIntervalRef.current);
      pollIntervalRef.current = null;
    }
  }, []);

  const startPollingJob = useCallback(
    (jobId: string) => {
      stopPolling();

      const pollOnce = async () => {
        try {
          const status = await api.getImportJobStatus(jobId);
          setActiveJob(status);

          if (status.status === 'Completed') {
            stopPolling();
            sessionStorage.removeItem(ACTIVE_JOB_STORAGE_KEY);
            await onRefreshTopics();
          } else if (status.status === 'Failed') {
            stopPolling();
            sessionStorage.removeItem(ACTIVE_JOB_STORAGE_KEY);
            setError(status.error || 'Import pliku PDF zakończył się błędem.');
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
        processedChunks: 0,
        totalChunks: 0,
        importedTopicsCount: 0,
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
      if (expandedId === topic.id) {
        setExpandedId(null);
      }
      await onRefreshTopics();
    } catch (err) {
      setError(getFriendlyErrorMessage(err));
    } finally {
      setDeletingId(null);
    }
  };

  const isJobRunning = activeJob?.status === 'Queued' || activeJob?.status === 'Processing';
  const chunkProgressPercent =
    activeJob && activeJob.totalChunks > 0
      ? Math.round((activeJob.processedChunks / activeJob.totalChunks) * 100)
      : activeJob?.status === 'Completed'
        ? 100
        : 10;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      {/* Drag & drop PDF ingestion card */}
      <section className="overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white p-6 shadow-sm vice-hairline-top">
        <div className="mb-1 font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-[#6B7280]">
          MATERIAŁY WŁAŚCICIELA / SANITYZACJA PDF
        </div>
        <h1 className="text-xl font-semibold tracking-tight text-[#09090B]">Import notatek PDF</h1>
        <p className="mt-1 text-sm text-[#52525B]">
          Wgraj notatki z nauki (do 15 MB). Backend automatycznie podzieli duże pliki na fragmenty po 18 stron,
          oczyści błędy i akcenty hiszpańskie oraz zaktualizuje Twój profil gramatyczny.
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
            MAKSYMALNIE 15 MB • ASYNCHRONICZNE PRZETWARZANIE W TLE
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
                <span>
                  {activeJob.status === 'Queued' && 'Zadanie w kolejce — przygotowanie pliku...'}
                  {activeJob.status === 'Processing' &&
                    `Przetwarzanie chunków: ${activeJob.processedChunks} / ${activeJob.totalChunks || '?'}`}
                  {activeJob.status === 'Completed' &&
                    `Import zakończony — zapisano tematów: ${activeJob.importedTopicsCount}`}
                  {activeJob.status === 'Failed' && 'Import nie powiódł się'}
                </span>
              </div>

              <span className="font-mono text-[11px] text-[#6B7280]">{chunkProgressPercent}%</span>
            </div>

            <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[#E5E7EB]">
              <div
                className={`h-full transition-all duration-300 ${
                  activeJob.status === 'Failed' ? 'bg-rose-500' : 'vice-gradient-bg'
                }`}
                style={{ width: `${chunkProgressPercent}%` }}
              />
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

      {/* Curriculum topic list */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-mono text-xs font-semibold uppercase tracking-[0.14em] text-[#6B7280]">
            DOSTĘPNE TEMATY ({topics.length})
          </h2>
        </div>

        <div className="space-y-2.5">
          {topics.map((topic) => {
            const isExpanded = expandedId === topic.id;
            const isConfirming = confirmDeleteId === topic.id;

            return (
              <div key={topic.id} className="overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                  <button
                    type="button"
                    onClick={() => setExpandedId(isExpanded ? null : topic.id)}
                    className="flex flex-1 items-center gap-3 text-left"
                  >
                    <span className="rounded-md border border-[#E5E7EB] bg-[#FAFAFA] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#18181B]">
                      {topic.level}
                    </span>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-[#09090B]">{topic.title}</span>
                        <span
                          className={`rounded-full px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider ${
                            topic.isDemoSeed
                              ? 'border border-[#E5E7EB] bg-[#FAFAFA] text-[#6B7280]'
                              : 'vice-pill-border text-[#09090B]'
                          }`}
                        >
                          {topic.isDemoSeed ? 'Demo' : topic.sourceName}
                        </span>
                      </div>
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
                          onClick={() => setConfirmDeleteId(topic.id)}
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
                      onClick={() => setExpandedId(isExpanded ? null : topic.id)}
                      aria-label="Rozwiń szczegóły tematu"
                      className="rounded-lg border border-[#E5E7EB] bg-[#FAFAFA] p-1.5 text-[#52525B] hover:text-[#09090B]"
                    >
                      {isExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                {isExpanded && (
                  <div className="space-y-4 border-t border-[#E5E7EB] bg-[#FAFAFA]/60 px-5 py-4">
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
      </section>
    </div>
  );
}
