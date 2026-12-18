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
import type { NotificationVariant } from '../components/NotificationDock';
import { PaginationBar } from '../components/PaginationBar';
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

function pluralPl(count: number, one: string, few: string, many: string): string {
  if (count === 1) {
    return `${count} ${one}`;
  }
  const mod10 = count % 10;
  const mod100 = count % 100;
  return `${count} ${mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14) ? few : many}`;
}

function DeleteConfirmActions({
  confirmLabel,
  busy,
  onConfirm,
  onCancel,
}: {
  confirmLabel: string;
  busy: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <div className="inline-flex shrink-0 items-center gap-1.5">
      <button
        type="button"
        onClick={onConfirm}
        disabled={busy}
        className="inline-flex items-center gap-1 rounded-xl bg-vice-pink px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-vice-pink-hover disabled:opacity-45"
      >
        {busy && <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />}
        <span>{confirmLabel}</span>
      </button>
      <button type="button" onClick={onCancel} className="studio-btn-secondary px-3 py-1.5 text-xs">
        Anuluj
      </button>
    </div>
  );
}

// Flat editorial Owner-only curriculum manager with obsidian PDF dropzone, smooth live import bar, and borderless accordions.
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
          sourceName: topic.isDemoSeed ? 'Materiały demonstracyjne' : topic.sourceName,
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
    return Array.from(groupMap.values()).sort((a, b) =>
      a.isDemoSeed !== b.isDemoSeed ? (a.isDemoSeed ? 1 : -1) : a.sourceName.localeCompare(b.sourceName, 'pl'),
    );
  }, [topics]);

  const totalVocabulary = useMemo(
    () => sourceGroups.reduce((sum, group) => sum + group.totalVocabulary, 0),
    [sourceGroups],
  );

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
      pollIntervalRef.current = window.setInterval(() => void pollOnce(), 2000);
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
    return () => stopPolling();
  }, [startPollingJob, stopPolling]);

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
    void handleSelectedFile(event.dataTransfer.files[0]);
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    void handleSelectedFile(event.target.files?.[0]);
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
      onNotify(`Usunięto grupę „${sourceName}” (${pluralPl(response.deletedCount, 'temat', 'tematy', 'tematów')}).`, 'info');
    } catch (err) {
      onNotify(getFriendlyErrorMessage(err), 'error');
    } finally {
      setDeletingSource(null);
    }
  };

  const isGroupExpanded = (group: SourceTopicGroup): boolean =>
    group.key in expandedGroups ? expandedGroups[group.key] : group.topics.length <= 12;

  const toggleGroup = (group: SourceTopicGroup) => {
    setExpandedGroups((prev) => ({ ...prev, [group.key]: !isGroupExpanded(group) }));
  };

  const setGroupPage = (groupKey: string, nextPage: number) => {
    setExpandedTopicId(null);
    setGroupPages((prev) => ({ ...prev, [groupKey]: nextPage }));
  };

  const isJobRunning = activeJob?.status === 'Queued' || activeJob?.status === 'Processing';
  const progressPercent = computeProgressPercent(activeJob);
  const [displayProgress, setDisplayProgress] = useState(progressPercent);

  // Glide smoothly toward real server progress and gently creep between chunk polls (never exceeding the next milestone).
  useEffect(() => {
    setDisplayProgress((prev) => {
      if (!activeJob) {
        return 0;
      }
      if (!isJobRunning || progressPercent > prev || progressPercent === 100) {
        return progressPercent;
      }
      return prev;
    });
  }, [activeJob, isJobRunning, progressPercent]);

  useEffect(() => {
    if (!isJobRunning || !activeJob) {
      return;
    }
    const chunkStep = activeJob.totalChunks > 0 ? Math.max(4, Math.floor(92 / activeJob.totalChunks) - 2) : 12;
    const cap = Math.min(96, progressPercent + chunkStep);
    const timer = window.setInterval(() => {
      setDisplayProgress((prev) => (prev >= cap ? prev : Math.min(cap, prev + Math.max(0.35, (cap - prev) * 0.08))));
    }, 600);
    return () => window.clearInterval(timer);
  }, [activeJob, isJobRunning, progressPercent]);

  const shownProgress = Math.round(displayProgress);
  const isRetryNotice = Boolean(
    activeJob?.statusMessage &&
      (activeJob.statusMessage.toLowerCase().includes('ponawiam') ||
        activeJob.statusMessage.toLowerCase().includes('przeciążenie') ||
        activeJob.statusMessage.toLowerCase().includes('limit')),
  );

  return (
    <div className="space-y-6 pt-2 sm:space-y-8 sm:pt-4">
      {/* Minimal open-canvas header with inline slash telemetry */}
      <header className="flex flex-col items-center justify-between gap-3 text-center md:flex-row md:items-end md:text-left">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 font-mono text-[10px] font-semibold tracking-[0.18em] uppercase text-ink-subtle sm:text-[11px]">
            <span className="h-1.5 w-1.5 rounded-full vice-gradient-bg" aria-hidden="true" />
            <span>Baza materiałów</span>
            <InfoHint
              heading="Jak działa import PDF"
              content="Habla wyciąga tekst z PDF-a bez OCR, dzieli go na tematy, czyści literówki i zapisuje gotowy zakres w SQLite. Możesz bezpiecznie odświeżyć stronę - duplikaty są automatycznie pomijane."
              ariaLabel="Więcej informacji o imporcie PDF"
              preferredSide="bottom"
            />
          </div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">Materiały</h1>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-y-1 font-mono text-[10.5px] font-medium tracking-[0.14em] uppercase text-ink-subtle tabular-nums">
          <span>{pluralPl(sourceGroups.length, 'źródło', 'źródła', 'źródeł')}</span>
          <span className="studio-nav-slash mx-3 h-3!" aria-hidden="true" />
          <span>{pluralPl(topics.length, 'temat', 'tematy', 'tematów')}</span>
          <span className="studio-nav-slash mx-3 h-3!" aria-hidden="true" />
          <span>{pluralPl(totalVocabulary, 'zwrot', 'zwroty', 'zwrotów')}</span>
        </div>
      </header>

      {/* Single obsidian GPU Vice-rimmed PDF dropzone & live background import bar */}
      <section className="home-mockup-light shadow-[0_26px_60px_-32px_rgba(0,0,0,0.75),0_12px_34px_-24px_rgba(236,72,153,0.3)]!">
        <div
          data-surface="dark"
          onDragOver={(event) => {
            event.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={`home-dark-atmosphere m-[1.5px] rounded-[18.5px] p-5 text-white transition-colors duration-250 sm:px-7 sm:py-6 ${
            isDragging ? 'ring-2 ring-vice-pink ring-inset' : ''
          }`}
        >
          <div className="flex flex-col items-center justify-between gap-4 text-center sm:flex-row sm:text-left">
            <div className="flex flex-col items-center gap-3 sm:flex-row">
              <span
                className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition-colors ${
                  isDragging
                    ? 'border-vice-pink bg-vice-pink/15 text-vice-pink'
                    : 'border-white/14 bg-white/6 text-zinc-200'
                }`}
              >
                <UploadCloud className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="space-y-0.5">
                <div className="font-display text-sm font-semibold text-white sm:text-base">
                  {hasFinePointer ? 'Upuść plik PDF lub wybierz z dysku' : 'Wybierz plik PDF z urządzenia'}
                </div>
                <div className="font-mono text-[10px] tracking-[0.16em] uppercase text-zinc-400">
                  PDF · MAX 15 MB · Notatki tekstowe
                </div>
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
              className="studio-btn-primary inline-flex w-full shrink-0 items-center justify-center gap-2 px-5 py-2.5 text-xs sm:w-auto sm:text-sm"
            >
              {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4" />}
              <AnimatedEllipsisText text={uploading ? 'Wysyłanie...' : 'Wybierz PDF'} />
            </button>
          </div>

          {activeJob && (
            <div className="studio-enter mt-5 border-t border-white/12 pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="inline-flex items-center gap-2 font-medium text-white">
                  {isJobRunning && <Loader2 className="h-3.5 w-3.5 animate-spin text-vice-pink" />}
                  {activeJob.status === 'Completed' && <CheckCircle2 className="h-3.5 w-3.5 text-vice-violet" />}
                  {activeJob.status === 'Failed' && <AlertCircle className="h-3.5 w-3.5 text-vice-pink" />}
                  <AnimatedEllipsisText text={formatJobHeadline(activeJob)} />
                </div>
                <span className="font-mono text-[11px] font-semibold tabular-nums text-zinc-200">{shownProgress}%</span>
              </div>

              <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-white/12">
                <div
                  className={`h-full transition-[width] duration-700 ease-out ${
                    activeJob.status === 'Failed' ? 'bg-vice-pink' : 'vice-gradient-flow'
                  }`}
                  style={{ width: `${displayProgress.toFixed(1)}%` }}
                />
              </div>

              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span className={isRetryNotice ? 'font-medium text-vice-orange' : 'text-zinc-400'}>
                  <AnimatedEllipsisText
                    text={
                      activeJob.statusMessage ??
                      (activeJob.currentItem ? `Bieżąca partia: ${activeJob.currentItem}` : 'Oczekiwanie na status...')
                    }
                  />
                </span>
                <span className="font-mono tabular-nums text-zinc-400">
                  Zapisano: {activeJob.importedTopicsCount}
                  {activeJob.skippedTopicsCount > 0 ? ` · Pominięto: ${activeJob.skippedTopicsCount}` : ''}
                </span>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Flat editorial grouped accordions */}
      <section>
        {sourceGroups.length === 0 ? (
          <div className="flex min-h-40 flex-col items-center justify-center border-y border-hairline px-4 py-10 text-center">
            <p className="font-display text-base font-semibold text-ink">Brak zaimportowanych materiałów</p>
            <p className="mt-1 text-xs text-ink-subtle">Wrzuć pierwszy plik PDF powyżej, aby zbudować zakres tematów.</p>
          </div>
        ) : (
          <div className="divide-y divide-hairline border-y border-hairline">
            {sourceGroups.map((group) => {
              const expanded = isGroupExpanded(group);
              const isConfirmingGroup = confirmDeleteSource === group.sourceName;
              const isDeletingGroup = deletingSource === group.sourceName;
              const totalPages = Math.max(1, Math.ceil(group.topics.length / TOPICS_PER_PAGE));
              const currentPage = Math.min(groupPages[group.key] ?? 1, totalPages);
              const pageStart = (currentPage - 1) * TOPICS_PER_PAGE;
              const visibleTopics = group.topics.slice(pageStart, pageStart + TOPICS_PER_PAGE);

              return (
                <div key={group.key} className="bg-canvas/50">
                  <div className="flex items-center justify-between gap-2.5 px-2 py-4 transition-colors hover:bg-canvas sm:gap-4 sm:px-4">
                    <button
                      type="button"
                      onClick={() => toggleGroup(group)}
                      aria-expanded={expanded}
                      className="flex min-w-0 flex-1 items-center gap-3 text-left sm:gap-3.5"
                    >
                      <span
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                          group.isDemoSeed ? 'bg-surface-soft text-ink-muted' : 'bg-ink text-white'
                        }`}
                      >
                        <FolderOpen className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                          <span className="truncate font-display text-sm font-bold text-ink sm:text-base">
                            {group.sourceName}
                          </span>
                          {group.levels.map((level) => (
                            <span
                              key={level}
                              className="shrink-0 font-mono text-[10px] font-semibold tracking-wider text-vice-pink"
                            >
                              {level}
                            </span>
                          ))}
                        </div>
                        <div className="mt-0.5 font-mono text-[10.5px] tracking-[0.06em] text-ink-subtle tabular-nums">
                          {pluralPl(group.topics.length, 'temat', 'tematy', 'tematów')} ·{' '}
                          {pluralPl(group.totalVocabulary, 'zwrot', 'zwroty', 'zwrotów')}
                        </div>
                      </div>
                    </button>

                    <div className="flex shrink-0 items-center gap-1.5">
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
                            className="studio-btn-danger inline-flex items-center justify-center gap-1.5 p-2 text-xs sm:px-3 sm:py-1.5"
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
                        <div className="hidden sm:inline-flex">
                          <DeleteConfirmActions
                            confirmLabel={`Potwierdź (${group.topics.length})`}
                            busy={isDeletingGroup}
                            onConfirm={() => void handleConfirmDeleteSource(group.sourceName)}
                            onCancel={() => setConfirmDeleteSource(null)}
                          />
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={() => toggleGroup(group)}
                        aria-label={expanded ? 'Zwiń grupę tematów' : 'Rozwiń grupę tematów'}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-ink-subtle transition-colors hover:bg-surface-soft hover:text-ink"
                      >
                        <ChevronDown
                          className={`h-4 w-4 transition-transform duration-400 ${expanded ? 'rotate-180 text-ink' : ''}`}
                        />
                      </button>
                    </div>
                  </div>

                  {/* Mobile inline delete confirmation */}
                  {!group.isDemoSeed && isConfirmingGroup && (
                    <div className="studio-enter flex items-center justify-between gap-2 border-t border-hairline/75 bg-white/80 px-3 py-2.5 sm:hidden">
                      <span className="text-xs font-medium text-ink-muted">Usunąć grupę ({group.topics.length})?</span>
                      <DeleteConfirmActions
                        confirmLabel="Potwierdź"
                        busy={isDeletingGroup}
                        onConfirm={() => void handleConfirmDeleteSource(group.sourceName)}
                        onCancel={() => setConfirmDeleteSource(null)}
                      />
                    </div>
                  )}

                  <CollapsibleSection isOpen={expanded}>
                    <div className="divide-y divide-hairline/70 border-t border-hairline/75 bg-white/75">
                      {visibleTopics.map((topic) => {
                        const isTopicExpanded = expandedTopicId === topic.id;
                        const isConfirming = confirmDeleteId === topic.id;

                        return (
                          <div key={topic.id} className="pl-2 sm:pl-14">
                            <div className="flex flex-wrap items-center justify-between gap-2 py-3 pr-2 transition-colors hover:bg-canvas/70 sm:gap-3 sm:pr-4">
                              <button
                                type="button"
                                onClick={() => setExpandedTopicId(isTopicExpanded ? null : topic.id)}
                                aria-expanded={isTopicExpanded}
                                className="flex min-w-0 flex-1 items-center gap-3 text-left"
                              >
                                <span className="w-7 shrink-0 font-mono text-[10px] font-semibold tracking-wider text-ink-subtle">
                                  {topic.level}
                                </span>
                                <div className="min-w-0 flex-1">
                                  <div className="truncate text-sm font-medium text-ink sm:whitespace-normal">
                                    {topic.title}
                                  </div>
                                  <div className="mt-0.5 font-mono text-[10.5px] text-ink-subtle tabular-nums">
                                    {topic.grammarFocus.length} gramatyka ·{' '}
                                    {pluralPl(topic.vocabulary.length, 'zwrot', 'zwroty', 'zwrotów')}
                                  </div>
                                </div>
                              </button>

                              <div className="flex items-center gap-1">
                                {!topic.isDemoSeed &&
                                  (isConfirming ? (
                                    <DeleteConfirmActions
                                      confirmLabel="Potwierdź"
                                      busy={deletingId === topic.id}
                                      onConfirm={() => void handleConfirmDeleteTopic(topic)}
                                      onCancel={() => setConfirmDeleteId(null)}
                                    />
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
                                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-ink-icon transition-colors hover:bg-vice-pink/10 hover:text-vice-pink-deep disabled:opacity-45"
                                      >
                                        {deletingId === topic.id ? (
                                          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                                        ) : (
                                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                        )}
                                      </button>
                                    </StudioTooltip>
                                  ))}

                                <button
                                  type="button"
                                  onClick={() => setExpandedTopicId(isTopicExpanded ? null : topic.id)}
                                  aria-label={isTopicExpanded ? 'Zwiń szczegóły tematu' : 'Rozwiń szczegóły tematu'}
                                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-ink-subtle transition-colors hover:bg-surface-soft hover:text-ink"
                                >
                                  <ChevronDown
                                    className={`h-3.5 w-3.5 transition-transform duration-400 ${
                                      isTopicExpanded ? 'rotate-180 text-ink' : ''
                                    }`}
                                  />
                                </button>
                              </div>
                            </div>

                            <CollapsibleSection isOpen={isTopicExpanded}>
                              <div className="editorial-rail mr-3 mb-4 ml-2 space-y-4 py-2 sm:mr-6 sm:ml-0 sm:pl-5">
                                <div>
                                  <div className="mb-2 font-mono text-[9.5px] font-semibold tracking-[0.16em] uppercase text-ink-subtle">
                                    Zakres gramatyczny
                                  </div>
                                  <div className="flex flex-wrap gap-1.5">
                                    {topic.grammarFocus.map((grammar, idx) => (
                                      <span
                                        key={idx}
                                        className="rounded-lg bg-surface-soft px-2.5 py-1 text-xs font-medium text-ink"
                                      >
                                        {grammar}
                                      </span>
                                    ))}
                                  </div>
                                </div>

                                <div>
                                  <div className="mb-2 font-mono text-[9.5px] font-semibold tracking-[0.16em] uppercase text-ink-subtle">
                                    Słownictwo i zwroty ({topic.vocabulary.length})
                                  </div>
                                  <div className="grid gap-x-8 sm:grid-cols-2">
                                    {topic.vocabulary.map((item, idx) => (
                                      <div
                                        key={idx}
                                        className="flex items-baseline justify-between gap-3 border-b border-hairline/65 py-1.5 text-xs"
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
                        <div className="sm:pl-10">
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
        )}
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
  return job.phase === 'Analyzing' ? 4 : 2;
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
