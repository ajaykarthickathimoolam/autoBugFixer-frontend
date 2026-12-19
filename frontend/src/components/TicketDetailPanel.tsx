import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { api, ApiError } from '../lib/api';
import { formatStamp, jiraBrowseUrl, plainText, platformLabel, relativeTime } from '../lib/jobGroups';
import { useJobEvents } from '../lib/sse';
import type { JobResponse, JobStatus, ProjectResponse } from '../lib/types';
import { JobStatusPill } from './JobStatusPill';

const PIPELINE = ['Ticket Analysis', 'Repository Analysis', 'AI Fix', 'Build & Test', 'Security Scan', 'Pull Request'];

const ACTIVITY: Record<JobStatus, string> = {
  RECEIVED: 'Ticket received',
  ANALYZING: 'Ticket analysis',
  CLONING: 'Repository analysis',
  FIXING: 'AI fix completed',
  VERIFYING: 'Build & test',
  SCANNING: 'Security scan',
  AWAITING_INPUT: 'Waiting on an answer',
  AWAITING_APPROVAL: 'Waiting on approval',
  PAUSED: 'Paused',
  PR_CREATED: 'Pull request opened',
  NOTIFIED: 'Stakeholders notified',
  CLOSED: 'Closed',
  ESCALATED: 'Escalated',
  CANCELLED: 'Cancelled',
  FAILED: 'Failed',
};

const PAUSABLE: JobStatus[] = [
  'RECEIVED',
  'ANALYZING',
  'CLONING',
  'FIXING',
  'VERIFYING',
  'SCANNING',
  'AWAITING_INPUT',
  'AWAITING_APPROVAL',
];

const RESUME_STEP: Record<string, number> = {
  PLAN: 0,
  CLONE: 1,
  FIX: 2,
  VERIFY: 3,
  SCAN: 4,
  REMEDIATE: 4,
  PUSH: 5,
  PR: 5,
};

export function TicketDetailPanel({
  jobId,
  projects,
}: {
  jobId: string | null;
  projects: ProjectResponse[];
}) {
  const [job, setJob] = useState<JobResponse | null>(null);
  const [loading, setLoading] = useState(Boolean(jobId));
  const [error, setError] = useState<string | null>(null);
  const [acting, setActing] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [shownFor, setShownFor] = useState<string | null>(jobId);

  if (jobId !== shownFor) {
    setShownFor(jobId);
    setJob(null);
    setError(null);
    setActionError(null);
    setLoading(Boolean(jobId));
  }

  useEffect(() => {
    if (!jobId) return;
    let cancelled = false;
    api
      .getJob(jobId)
      .then((next) => {
        if (!cancelled) setJob(next);
      })
      .catch((err) => {
        if (cancelled) return;
        setJob(null);
        setError(err instanceof ApiError ? err.message : 'Failed to load job');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [jobId]);

  useJobEvents((updated) => {
    if (updated.id === jobId) setJob(updated);
  });

  async function act(label: string, fn: () => Promise<JobResponse>) {
    if (!jobId) return;
    setActing(label);
    setActionError(null);
    try {
      setJob(await fn());
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : `${label} failed`);
    } finally {
      setActing(null);
    }
  }

  if (!jobId) {
    return (
      <div className="flex h-full min-h-80 items-center justify-center rounded-3xl border border-dashed border-[color:var(--color-border-800)]">
        <p className="text-sm text-[color:var(--color-text-400)]">Select a job to see the ticket.</p>
      </div>
    );
  }

  if (loading && !job) {
    return <p className="text-sm text-[color:var(--color-text-400)]">Loading ticket…</p>;
  }

  if (!job) {
    return <p className="text-sm text-[color:var(--color-accent-red)]">{error ?? 'Job not found'}</p>;
  }

  const project = projects.find((item) => item.id === job.projectId);
  const platform = platformLabel(project);
  const jiraUrl = jiraBrowseUrl(project, job.ticketId);
  const description = plainText(job.ticketDescription);
  const summary = job.changePlan?.trim() || description || 'No summary yet. CodeHealer writes one after it reads the ticket.';
  const progress = pipelineProgress(job);
  const scanned = scanReached(job);
  const findings = Boolean(job.securityScanSummary?.trim());
  const securityLine = findings ? 'Security findings recorded' : scanned ? 'No Security Issues' : 'Not scanned yet';
  const activity = [...(job.statusHistory ?? [])].reverse().slice(0, 4);
  const awaitingPlan = job.status === 'AWAITING_APPROVAL';

  return (
    <div className="flex min-w-0 flex-col gap-5">
      <div>
        <p className="text-xs text-[color:var(--color-text-400)]">
          <Link to="/dashboard" className="hover:text-[color:var(--color-text-100)]">
            Dashboard
          </Link>
          <span className="px-1.5">›</span>
          Ticket Details
        </p>
        <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              {platform && (
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#5b46f5]">
                  <IconDiamond />
                  {platform}
                </span>
              )}
              <h1 className="text-2xl font-semibold tracking-tight text-[color:var(--color-text-100)]">
                {job.ticketTitle || job.ticketId}
              </h1>
              <JobStatusPill status={job.status} />
            </div>
            <p className="mt-1 text-sm text-[color:var(--color-text-400)]">
              <span className="font-medium text-[color:var(--color-text-100)]">{job.ticketId}</span>
              {job.projectName ? ` · ${job.projectName}` : ''}
            </p>
            {description && <p className="mt-2 line-clamp-2 max-w-3xl text-sm text-[color:var(--color-text-400)]">{description}</p>}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {job.prUrl && (
              <a href={job.prUrl} target="_blank" rel="noreferrer" className={ghostBtn}>
                View PR
              </a>
            )}
            {jiraUrl && (
              <a href={jiraUrl} target="_blank" rel="noreferrer" className={ghostBtn}>
                View in Jira
              </a>
            )}
            <MoreMenu job={job} acting={acting} onAct={act} />
          </div>
        </div>
      </div>

      {(actionError || error) && <p className="text-sm text-[color:var(--color-accent-red)]">{actionError || error}</p>}

      {job.status === 'FAILED' && job.failureReason && (
        <div className="rounded-2xl border border-[#e11d48]/30 bg-[#e11d48]/10 px-4 py-3 text-sm text-[color:var(--color-text-100)]">
          {job.failureReason}
        </div>
      )}

      {job.status === 'AWAITING_INPUT' && (
        <div className="rounded-2xl border border-[#5b46f5]/30 bg-[#5b46f5]/10 px-4 py-3 text-sm">
          {job.pendingQuestion || 'This job is waiting on an answer.'}{' '}
          <Link to={`/jobs/${job.id}`} className="font-semibold text-[#5b46f5]">
            Reply on the full job page
          </Link>
        </div>
      )}

      <Pipeline index={progress.index} failed={progress.failed} allDone={progress.allDone} />

      <section className="rounded-2xl border border-[#5b46f5]/15 bg-[#5b46f5]/8 px-5 py-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-[#5b46f5]">AI Summary</span>
            <span className="rounded-full bg-[color:var(--color-panel-900)] px-2 py-0.5 text-[11px] text-[color:var(--color-text-400)]">
              Powered by CodeHealer
            </span>
          </div>
          <Link to={`/jobs/${job.id}`} className="text-sm font-semibold text-[#5b46f5]">
            View Details →
          </Link>
        </div>
        <p className="mt-2 line-clamp-3 whitespace-pre-wrap text-sm text-[color:var(--color-text-100)]">{summary}</p>
        {awaitingPlan && job.pendingApproval === 'SECURITY' && (
          <p className="mt-2 text-xs text-[color:var(--color-text-400)]">
            Approving applies the security remediation, then runs build, tests, and the scan again.{' '}
            <Link to={`/jobs/${job.id}`} className="font-semibold text-[#5b46f5]">
              Read the plan
            </Link>
          </p>
        )}
        {awaitingPlan && job.pendingApproval === 'DIFF_SCOPE' && (
          <p className="mt-2 text-xs text-[color:var(--color-text-400)]">
            This change set is large or it touches workflow or credential files.{' '}
            <Link to={`/jobs/${job.id}#changes`} className="font-semibold text-[#5b46f5]">
              Review the file list
            </Link>
          </p>
        )}
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className={cardClass}>
          <h2 className="text-sm font-semibold">Ticket Details</h2>
          <dl className="mt-4 flex flex-col gap-3 text-sm">
            <DetailRow icon={<IconKey />} label={platform === 'Jira' ? 'Jira Key' : 'Ticket'}>
              {jiraUrl ? (
                <a href={jiraUrl} target="_blank" rel="noreferrer" className="font-medium text-[#5b46f5] hover:underline">
                  {job.ticketId}
                </a>
              ) : (
                <span className="font-medium">{job.ticketId}</span>
              )}
            </DetailRow>
            <DetailRow icon={<IconUser />} label="Assignee">
              {job.assigneeName || '—'}
            </DetailRow>
            <DetailRow icon={<IconCalendar />} label="Created">
              {formatStamp(job.createdAt)}
            </DetailRow>
            <DetailRow icon={<IconCalendar />} label="Updated">
              {formatStamp(job.updatedAt)}
            </DetailRow>
          </dl>
        </section>

        <section className={cardClass}>
          <div className="flex items-start justify-between gap-3">
            <h2 className="text-sm font-semibold">Security & Transparency</h2>
            {!findings && scanned && (
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-[#e7f8ee] text-[#159947]">
                <IconShield />
              </span>
            )}
          </div>
          <ul className="mt-4 flex flex-col gap-2.5 text-sm">
            <CheckLine label={`Files Read: ${job.filesRead?.length ?? 0}`} />
            <CheckLine label={`Files Changed: ${job.filesChanged?.length ?? 0}`} />
            <CheckLine label={`Commands Executed: ${job.commandsRun?.length ?? 0}`} />
            <CheckLine label={securityLine} warn={findings} muted={!findings && !scanned} />
          </ul>
        </section>
      </div>

      <section>
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="text-sm font-semibold">Recent Activity</h2>
          <Link to={`/jobs/${job.id}#timeline`} className="text-sm font-semibold text-[#5b46f5]">
            View Full Timeline →
          </Link>
        </div>
        {activity.length === 0 ? (
          <p className="text-sm text-[color:var(--color-text-400)]">No activity recorded yet.</p>
        ) : (
          <ol className="flex flex-col gap-3">
            {activity.map((event, index) => {
              const bad = event.status === 'FAILED' || event.status === 'CANCELLED' || event.status === 'ESCALATED';
              const detail = activityDetail(event.status, job);
              return (
                <li key={`${event.timestamp}-${index}`} className="flex gap-3">
                  <span
                    className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full ${
                      bad ? 'bg-[#fdecef] text-[#e11d48]' : 'bg-[#e7f8ee] text-[#159947]'
                    }`}
                  >
                    {bad ? <IconMinus /> : <IconCheck small />}
                  </span>
                  <div>
                    <p className="text-sm font-medium">{ACTIVITY[event.status] ?? event.status}</p>
                    <p className="text-xs text-[color:var(--color-text-400)]">
                      {detail ? `${detail} · ` : ''}
                      {relativeTime(event.timestamp)}
                    </p>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </section>

      <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
        <Link to={`/jobs/${job.id}#changes`} className={ghostBtn}>
          Review Changes
        </Link>
        <button
          type="button"
          disabled={!awaitingPlan || !!acting}
          title={awaitingPlan ? 'Approve this job' : 'Available when a plan is waiting for approval'}
          onClick={() => act('Approve', () => api.approveJob(job.id))}
          className="btn-brand inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold disabled:cursor-not-allowed"
        >
          <IconCheck />
          {acting === 'Approve' ? 'Approving…' : 'Approve Plan'}
        </button>
      </div>
    </div>
  );
}

function MoreMenu({
  job,
  acting,
  onAct,
}: {
  job: JobResponse;
  acting: string | null;
  onAct: (label: string, fn: () => Promise<JobResponse>) => void;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onPointer(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener('mousedown', onPointer);
    return () => document.removeEventListener('mousedown', onPointer);
  }, [open]);

  const canPause = PAUSABLE.includes(job.status);
  const canResume = job.status === 'PAUSED';
  const canCancel = canPause || canResume;

  return (
    <div className="relative" ref={rootRef}>
      <button type="button" className={ghostBtn} aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        More
        <span aria-hidden className="text-[10px]">▾</span>
      </button>
      {open && (
        <div className="absolute right-0 z-20 mt-1 w-48 rounded-xl border border-[color:var(--color-border-800)] bg-[color:var(--color-panel-900)] p-1 shadow-lg">
          {canPause && (
            <MenuButton
              disabled={!!acting}
              onClick={() => {
                setOpen(false);
                onAct('Pause', () => api.pauseJob(job.id));
              }}
            >
              {acting === 'Pause' ? 'Pausing…' : 'Pause'}
            </MenuButton>
          )}
          {canResume && (
            <MenuButton
              disabled={!!acting}
              onClick={() => {
                setOpen(false);
                onAct('Resume', () => api.resumeJob(job.id));
              }}
            >
              {acting === 'Resume' ? 'Resuming…' : 'Resume'}
            </MenuButton>
          )}
          {canCancel && (
            <MenuButton
              disabled={!!acting}
              onClick={() => {
                const reason = window.prompt('Cancel reason (optional)') ?? undefined;
                setOpen(false);
                onAct('Cancel', () => api.cancelJob(job.id, reason));
              }}
            >
              Cancel
            </MenuButton>
          )}
          <Link
            to={`/jobs/${job.id}`}
            onClick={() => setOpen(false)}
            className="block rounded-lg px-3 py-2 text-sm hover:bg-[color:var(--color-text-100)]/5"
          >
            Open full job
          </Link>
        </div>
      )}
    </div>
  );
}

function MenuButton({
  children,
  onClick,
  disabled,
}: {
  children: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-[color:var(--color-text-100)]/5 disabled:opacity-50"
    >
      {children}
    </button>
  );
}

function Pipeline({ index, failed, allDone }: { index: number; failed: boolean; allDone: boolean }) {
  return (
    <ol className="flex overflow-x-auto">
      {PIPELINE.map((label, step) => {
        const done = allDone || step < index;
        const current = !allDone && step === index;
        const upcoming = !done && !current;
        const lineDone = allDone || step < index;
        return (
          <li key={label} className="flex min-w-28 flex-1 flex-col items-center">
            <div className="flex w-full items-center">
              <span className={`h-0.5 flex-1 ${step === 0 ? 'bg-transparent' : lineDone || current ? 'bg-[#22c55e]' : 'bg-[#e5e7eb]'}`} />
              <span
                className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-xs font-semibold ${
                  done
                    ? 'bg-[#22c55e] text-white'
                    : current && failed
                      ? 'bg-[#e11d48] text-white'
                      : current
                        ? 'bg-[#3b6cff] text-white'
                        : 'border border-[#d5d8e2] bg-[color:var(--color-panel-900)] text-[#9aa1b5]'
                }`}
              >
                {done ? <IconCheck /> : step + 1}
              </span>
              <span
                className={`h-0.5 flex-1 ${
                  step === PIPELINE.length - 1 ? 'bg-transparent' : lineDone ? 'bg-[#22c55e]' : 'bg-[#e5e7eb]'
                }`}
              />
            </div>
            <p
              className={`mt-2 px-1 text-center text-[11px] font-medium leading-tight ${
                upcoming ? 'text-[color:var(--color-text-600)]' : 'text-[color:var(--color-text-100)]'
              }`}
            >
              {label}
            </p>
          </li>
        );
      })}
    </ol>
  );
}

function DetailRow({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="flex items-center gap-2 text-[color:var(--color-text-400)]">
        {icon}
        {label}
      </dt>
      <dd className="text-right">{children}</dd>
    </div>
  );
}

function CheckLine({ label, warn = false, muted = false }: { label: string; warn?: boolean; muted?: boolean }) {
  return (
    <li className={`flex items-center gap-2 ${warn ? 'text-[#e11d48]' : muted ? 'text-[color:var(--color-text-400)]' : ''}`}>
      <span className={warn ? 'text-[#e11d48]' : 'text-[#159947]'}>{warn ? <IconMinus /> : <IconCheck small />}</span>
      {label}
    </li>
  );
}

function pipelineProgress(job: JobResponse): { index: number; failed: boolean; allDone: boolean } {
  if (job.status === 'PR_CREATED' || job.status === 'NOTIFIED' || job.status === 'CLOSED') {
    return { index: 5, failed: false, allDone: true };
  }
  const terminal = job.status === 'FAILED' || job.status === 'CANCELLED' || job.status === 'ESCALATED' || job.status === 'PAUSED';
  const index = terminal && !job.resumeFrom ? furthestStep(job) : stepFor(job.status, job.pendingApproval, job.resumeFrom);
  return { index, failed: job.status === 'FAILED', allDone: false };
}

function stepFor(status: JobStatus, pending: string | null, resumeFrom: string | null): number {
  if (status === 'AWAITING_APPROVAL') {
    if (pending === 'SECURITY') return 4;
    if (pending === 'DIFF_SCOPE') return 5;
    return 0;
  }
  if (
    resumeFrom &&
    RESUME_STEP[resumeFrom] !== undefined &&
    (status === 'FAILED' || status === 'PAUSED' || status === 'CANCELLED' || status === 'ESCALATED')
  ) {
    return RESUME_STEP[resumeFrom];
  }
  if (status === 'CLONING') return 1;
  if (status === 'FIXING') return 2;
  if (status === 'VERIFYING') return 3;
  if (status === 'SCANNING') return 4;
  if (status === 'PR_CREATED' || status === 'NOTIFIED' || status === 'CLOSED') return 5;
  return 0;
}

function furthestStep(job: JobResponse): number {
  let max = 0;
  for (const event of job.statusHistory ?? []) {
    if (event.status === 'FAILED' || event.status === 'CANCELLED' || event.status === 'ESCALATED' || event.status === 'PAUSED') {
      continue;
    }
    max = Math.max(max, stepFor(event.status, job.pendingApproval, null));
  }
  return max;
}

function scanReached(job: JobResponse): boolean {
  if (job.status === 'SCANNING' || job.status === 'PR_CREATED' || job.status === 'NOTIFIED' || job.status === 'CLOSED') {
    return true;
  }
  return (job.statusHistory ?? []).some(
    (event) => event.status === 'SCANNING' || event.status === 'PR_CREATED' || event.status === 'NOTIFIED' || event.status === 'CLOSED'
  );
}

function activityDetail(status: JobStatus, job: JobResponse): string | null {
  if (status === 'FIXING' && job.filesChanged && job.filesChanged.length > 0) {
    const count = job.filesChanged.length;
    return `Code changes applied to ${count} file${count === 1 ? '' : 's'}`;
  }
  if (status === 'VERIFYING') return 'Build and tests';
  if (status === 'SCANNING') return job.securityScanSummary?.trim() ? 'Findings recorded' : 'Checking for vulnerabilities';
  if (status === 'PR_CREATED') return 'Pull request is open';
  if (status === 'FAILED') return job.failureReason;
  return null;
}

const cardClass = 'rounded-2xl border border-[color:var(--color-border-800)] bg-[color:var(--color-panel-900)] p-5 shadow-[0_12px_30px_-24px_rgba(20,24,40,0.45)]';
const ghostBtn =
  'inline-flex items-center gap-1.5 rounded-xl border border-[color:var(--color-border-800)] bg-[color:var(--color-panel-900)] px-3 py-2 text-xs font-semibold text-[color:var(--color-text-100)] hover:border-[color:var(--color-accent-primary)]/40';

function IconDiamond() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M12 2 4 9l8 13 8-13-8-7Z" />
    </svg>
  );
}

function IconCheck({ small = false }: { small?: boolean }) {
  const size = small ? 14 : 16;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden>
      <path d="m5 12 5 5L20 7" />
    </svg>
  );
}

function IconMinus() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden>
      <path d="M6 12h12" />
    </svg>
  );
}

function IconKey() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
      <circle cx="8" cy="15" r="4" />
      <path d="m11 12 9-9M16 7l2 2" />
    </svg>
  );
}

function IconUser() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
      <circle cx="12" cy="8" r="3.2" />
      <path d="M5 19c1.4-3 3.8-4.5 7-4.5S17.6 16 19 19" />
    </svg>
  );
}

function IconCalendar() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
      <rect x="4" y="5" width="16" height="15" rx="2" />
      <path d="M8 3v4M16 3v4M4 10h16" />
    </svg>
  );
}

function IconShield() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
      <path d="M12 3 5 6v6c0 4.2 2.8 7.4 7 9 4.2-1.6 7-4.8 7-9V6l-7-3Z" />
      <path d="m9 12 2 2 4-4" />
    </svg>
  );
}
