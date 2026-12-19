import type { JobStatus, ProjectResponse } from './types';

export type JobBucket = 'progress' | 'completed' | 'failed';
export type JobTab = 'all' | JobBucket;

const COMPLETED: JobStatus[] = ['PR_CREATED', 'NOTIFIED', 'CLOSED'];
const FAILED: JobStatus[] = ['FAILED', 'ESCALATED', 'CANCELLED'];

export function jobBucket(status: JobStatus): JobBucket {
  if (COMPLETED.includes(status)) return 'completed';
  if (FAILED.includes(status)) return 'failed';
  return 'progress';
}

export function matchesTab(status: JobStatus, tab: JobTab): boolean {
  if (tab === 'all') return true;
  return jobBucket(status) === tab;
}

export function bucketLabel(status: JobStatus): string {
  if (status === 'ESCALATED') return 'Escalated';
  if (status === 'CANCELLED') return 'Cancelled';
  if (status === 'FAILED') return 'Failed';
  if (COMPLETED.includes(status)) return 'Completed';
  return 'In Progress';
}

export function platformLabel(project: ProjectResponse | undefined): string | null {
  if (!project) return null;
  return project.agilePlatform === 'JIRA' ? 'Jira' : 'Zoho';
}

export function jiraBrowseUrl(project: ProjectResponse | undefined, ticketId: string): string | null {
  if (!project || project.agilePlatform !== 'JIRA' || !project.jiraBaseUrl || !ticketId) return null;
  const base = project.jiraBaseUrl.replace(/\/+$/, '');
  return `${base}/browse/${encodeURIComponent(ticketId)}`;
}

export function prLabel(url: string): string {
  const match = url.match(/\/(?:pull|pull-requests|merge_requests)\/(\d+)/);
  return match ? `PR #${match[1]}` : 'View PR';
}

export function relativeTime(iso: string | null | undefined): string {
  if (!iso) return '';
  const diff = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(diff) || diff < 45_000) return 'just now';
  const minutes = Math.round(diff / 60_000);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? '' : 's'} ago`;
  const days = Math.round(hours / 24);
  return `${days} day${days === 1 ? '' : 's'} ago`;
}

export function formatStamp(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function plainText(value: string | null | undefined): string {
  if (!value) return '';
  const compact = value.replace(/\s+/g, ' ').trim();
  if (!/[<>]/.test(value)) return compact;
  const doc = new DOMParser().parseFromString(value, 'text/html');
  return (doc.body.textContent || '').replace(/\s+/g, ' ').trim();
}

export function looksLikeTicketKey(value: string): boolean {
  return /^[A-Za-z][A-Za-z0-9]*-\d+$/.test(value.trim());
}
