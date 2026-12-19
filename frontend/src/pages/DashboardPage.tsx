import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, ApiError } from '../lib/api';
import { looksLikeTicketKey, matchesTab, platformLabel, prLabel, relativeTime, type JobTab } from '../lib/jobGroups';
import { useJobEvents } from '../lib/sse';
import type { JobResponse, ProjectResponse, PulseOverview } from '../lib/types';
import { JobStatusPill } from '../components/JobStatusPill';
import { TicketDetailPanel } from '../components/TicketDetailPanel';

const PAGE_SIZE = 30;

const TABS: { id: JobTab; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'progress', label: 'In Progress' },
  { id: 'completed', label: 'Completed' },
  { id: 'failed', label: 'Failed' },
];

export function DashboardPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const q = searchParams.get('q') ?? '';
  const selectedId = searchParams.get('job');
  const [tab, setTab] = useState<JobTab>('all');
  const [jobs, setJobs] = useState<JobResponse[]>([]);
  const [projects, setProjects] = useState<ProjectResponse[]>([]);
  const [pulse, setPulse] = useState<PulseOverview | null>(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadedQuery, setLoadedQuery] = useState<string | null>(null);
  const seenQuery = useRef<string | null>(null);

  if (loadedQuery !== q) {
    setLoadedQuery(q);
    setLoading(true);
    setError(null);
    setPage(1);
  }

  useEffect(() => {
    api.listProjects().then(setProjects).catch(() => {});
    api.pulseOverview().then(setPulse).catch(() => {});
  }, []);

  useEffect(() => {
    if (seenQuery.current === null) {
      seenQuery.current = q;
      return;
    }
    if (seenQuery.current === q) return;
    seenQuery.current = q;
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete('job');
        return next;
      },
      { replace: true }
    );
  }, [q, setSearchParams]);

  useEffect(() => {
    let cancelled = false;
    api
      .listJobs(jobQuery(q, 1))
      .then((res) => {
        if (cancelled) return;
        setJobs(res.items);
        setTotalPages(Math.max(1, res.totalPages));
      })
      .catch((err) => {
        if (cancelled) return;
        setJobs([]);
        setError(err instanceof ApiError ? err.message : 'Failed to load jobs');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [q]);

  useEffect(() => {
    if (loading) return;
    if (searchParams.get('job')) return;
    const pool = jobs.filter((job) => matchesTab(job.status, tab));
    if (pool.length === 0) return;
    const nextJob = pool.find((job) => matchesTab(job.status, 'progress')) ?? pool[0];
    const params = new URLSearchParams(searchParams);
    params.set('job', nextJob.id);
    setSearchParams(params, { replace: true });
  }, [loading, jobs, tab, searchParams, setSearchParams]);

  useJobEvents((updated) => {
    setJobs((list) => {
      const index = list.findIndex((job) => job.id === updated.id);
      if (index === -1) {
        if (q) return list;
        return [updated, ...list];
      }
      const next = list.slice();
      next[index] = updated;
      return next;
    });
    api.pulseOverview().then(setPulse).catch(() => {});
  });

  async function loadMore() {
    if (loadingMore || page >= totalPages) return;
    setLoadingMore(true);
    try {
      const nextPage = page + 1;
      const res = await api.listJobs(jobQuery(q, nextPage));
      setJobs((current) => {
        const seen = new Set(current.map((job) => job.id));
        return [...current, ...res.items.filter((job) => !seen.has(job.id))];
      });
      setPage(nextPage);
      setTotalPages(Math.max(1, res.totalPages));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load more jobs');
    } finally {
      setLoadingMore(false);
    }
  }

  function selectJob(id: string) {
    const next = new URLSearchParams(searchParams);
    next.set('job', id);
    setSearchParams(next, { replace: true });
  }

  const visible = jobs.filter((job) => matchesTab(job.status, tab));
  const projectsById = new Map(projects.map((project) => [project.id, project]));

  return (
    <div className="flex flex-col gap-4 lg:h-full lg:min-h-0">
      {pulse?.killSwitchArmed && (
        <div className="rounded-2xl border border-[color:var(--color-accent-red)]/40 bg-[color:var(--color-accent-red)]/10 px-4 py-3 text-sm text-[color:var(--color-accent-red)]">
          Kill switch armed{pulse.killSwitchReason ? `: ${pulse.killSwitchReason}` : ''}. Agents will not act until an admin disarms it.
        </div>
      )}

      <div className="flex min-h-0 flex-1 flex-col gap-4 lg:flex-row">
        <section className="flex w-full shrink-0 flex-col lg:h-full lg:w-[340px]">
          <Link to="/projects" className="btn-brand inline-flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold">
            <span aria-hidden>+</span>
            New Bug Fix Job
          </Link>

          <div className="mt-4 flex gap-1 overflow-x-auto border-b border-[color:var(--color-border-800)]" role="tablist" aria-label="Job status">
            {TABS.map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setTab(item.id)}
                  className={`shrink-0 border-b-2 px-3 py-2 text-sm font-medium ${
                    active
                      ? 'border-[#5b46f5] text-[#5b46f5]'
                      : 'border-transparent text-[color:var(--color-text-400)] hover:text-[color:var(--color-text-100)]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          <div className="mt-3 flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto pr-1">
            {error && <p className="text-sm text-[color:var(--color-accent-red)]">{error}</p>}
            {loading && visible.length === 0 && <p className="text-sm text-[color:var(--color-text-400)]">Loading jobs…</p>}
            {!loading && visible.length === 0 && (
              <p className="rounded-2xl border border-dashed border-[color:var(--color-border-800)] px-4 py-8 text-center text-sm text-[color:var(--color-text-400)]">
                No jobs in this view.
              </p>
            )}
            {visible.map((job) => {
              const selected = job.id === selectedId;
              const platform = platformLabel(projectsById.get(job.projectId));
              return (
                <button
                  key={job.id}
                  type="button"
                  onClick={() => selectJob(job.id)}
                  className={`w-full rounded-2xl border p-4 text-left shadow-[0_12px_30px_-24px_rgba(20,24,40,0.55)] ${
                    selected
                      ? 'border-[#5b46f5] bg-[#5b46f5]/10'
                      : 'border-[color:var(--color-border-800)] bg-[color:var(--color-panel-900)] hover:border-[#5b46f5]/35'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5b46f5]">
                      <IconDiamond />
                      {platform ?? 'Ticket'}
                    </span>
                    <JobStatusPill status={job.status} />
                  </div>
                  <p className="mt-2 line-clamp-2 text-sm font-semibold text-[color:var(--color-text-100)]">
                    {job.ticketTitle || job.ticketId}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[color:var(--color-text-400)]">
                    <span>{job.ticketId}</span>
                    {job.projectName && (
                      <>
                        <span aria-hidden>·</span>
                        <span className="truncate">{job.projectName}</span>
                      </>
                    )}
                  </div>
                  <div className="mt-2 flex items-center justify-between gap-2 text-xs text-[color:var(--color-text-600)]">
                    <span>{relativeTime(job.updatedAt)}</span>
                    {job.prUrl && (
                      <a
                        href={job.prUrl}
                        target="_blank"
                        rel="noreferrer"
                        onClick={(event) => event.stopPropagation()}
                        className="font-medium text-[color:var(--color-text-400)] hover:text-[#5b46f5]"
                      >
                        {prLabel(job.prUrl)}
                      </a>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {page < totalPages && (
            <button
              type="button"
              onClick={loadMore}
              disabled={loadingMore}
              className="mt-3 w-full rounded-xl border border-[color:var(--color-border-800)] bg-[color:var(--color-panel-900)] px-3 py-2.5 text-sm font-medium text-[color:var(--color-text-400)] hover:text-[color:var(--color-text-100)] disabled:opacity-50"
            >
              {loadingMore ? 'Loading…' : 'View all jobs →'}
            </button>
          )}
        </section>

        <section className="min-w-0 flex-1 lg:overflow-y-auto lg:pr-1">
          <TicketDetailPanel jobId={selectedId} projects={projects} />
        </section>
      </div>
    </div>
  );
}

function jobQuery(q: string, page: number) {
  const trimmed = q.trim();
  const key = looksLikeTicketKey(trimmed);
  return {
    ticketId: key ? trimmed : undefined,
    ticketTitle: trimmed && !key ? trimmed : undefined,
    page,
    pageSize: PAGE_SIZE,
  };
}

function IconDiamond() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M12 2 4 9l8 13 8-13-8-7Z" />
    </svg>
  );
}
