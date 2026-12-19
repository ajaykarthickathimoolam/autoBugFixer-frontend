import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, Outlet, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useJobEvents } from '../lib/sse';
import { ThemeToggle } from '../lib/theme';
import type { ExceptionRecord, JobResponse, PageKey, PulseOverview } from '../lib/types';
import logo from '../assets/logo.png';

const NAV_ITEMS: { to: string; label: string; page: PageKey; icon: ReactNode }[] = [
  { to: '/dashboard', label: 'Dashboard', page: 'DASHBOARD', icon: <IconHome /> },
  { to: '/projects', label: 'Projects', page: 'PROJECTS', icon: <IconFolder /> },
  { to: '/board', label: 'Board', page: 'BOARD', icon: <IconBoard /> },
  { to: '/admin', label: 'Admin', page: 'ADMIN', icon: <IconSliders /> },
  { to: '/guide', label: 'User Guide', page: 'GUIDE', icon: <IconBook /> },
];

export function Layout() {
  const { username, pageAccess, logout } = useAuth();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const q = searchParams.get('q') ?? '';
  const [draft, setDraft] = useState<{ base: string; value: string } | null>(null);
  if (draft && draft.base !== q) {
    setDraft(null);
  }
  const searchInput = draft?.base === q ? draft.value : q;
  const searchRef = useRef<HTMLInputElement>(null);
  const visibleNavItems = NAV_ITEMS.filter((item) => pageAccess === null || pageAccess.includes(item.page));
  const initials = initialsFor(username);
  const canOpenGuide = pageAccess === null || pageAccess.includes('GUIDE');

  useEffect(() => {
    if (pathname !== '/dashboard') return;
    const handle = window.setTimeout(() => {
      const nextValue = searchInput.trim();
      if (nextValue === q) return;
      const next = new URLSearchParams(searchParams);
      if (nextValue) next.set('q', nextValue);
      else next.delete('q');
      setSearchParams(next, { replace: true });
    }, 400);
    return () => window.clearTimeout(handle);
  }, [searchInput, pathname, q, searchParams, setSearchParams]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        searchRef.current?.focus();
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  function onSearchSubmit(event: FormEvent) {
    event.preventDefault();
    const value = searchInput.trim();
    if (pathname === '/dashboard') {
      const next = new URLSearchParams(searchParams);
      if (value) next.set('q', value);
      else next.delete('q');
      setSearchParams(next, { replace: true });
      return;
    }
    navigate(value ? `/dashboard?q=${encodeURIComponent(value)}` : '/dashboard');
  }

  return (
    <div className="app-shell">
      <aside className="app-sidebar">
        <div className="px-4 pb-2 pt-5">
          <img src={logo} alt="CodeHealer" className="h-16 w-full object-contain object-left mix-blend-screen" />
        </div>
        <nav className="app-nav" aria-label="Primary">
          {visibleNavItems.map((item) => {
            const active =
              item.to === '/dashboard'
                ? pathname === '/dashboard' || pathname.startsWith('/jobs/')
                : pathname === item.to || pathname.startsWith(`${item.to}/`);
            return (
              <Link
                key={item.to}
                to={item.to}
                aria-current={active ? 'page' : undefined}
                className={`flex shrink-0 items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm transition-colors ${
                  active
                    ? 'bg-[#5b46f5] font-semibold text-white shadow-[0_10px_22px_-12px_rgba(91,70,245,0.95)]'
                    : 'font-medium text-[#b7bdd0] hover:bg-white/10 hover:text-white'
                }`}
              >
                {item.icon}
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="sidebar-foot flex flex-col gap-3 p-3">
          <div className="sidebar-secure rounded-2xl bg-[#171b33] p-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <IconShield />
              Secure & Transparent
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[#9aa3bd]">
              You stay in control. We help you fix faster.
            </p>
            {canOpenGuide && (
              <Link to="/guide" className="mt-3 inline-flex text-xs font-semibold text-[#a5a8ff] hover:text-white">
                Learn more →
              </Link>
            )}
          </div>
          <div className="rounded-2xl bg-[#171b33] p-3">
            <div className="flex items-center gap-3">
              <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#5b46f5] text-xs font-semibold text-white">
                {initials}
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-white">{username}</p>
                <p className="text-[11px] text-[#9aa3bd]">Signed in</p>
              </div>
            </div>
            <ThemeToggle className="sidebar-theme-toggle mt-3" />
            <button
              type="button"
              onClick={logout}
              className="mt-2 w-full rounded-xl border border-white/10 px-3 py-1.5 text-xs font-medium text-[#c5c9d8] transition-colors hover:border-[#fb7185]/50 hover:text-[#fb7185]"
            >
              Log out
            </button>
          </div>
        </div>
      </aside>
      <div className="app-main">
        <header className="app-topbar">
          <form onSubmit={onSearchSubmit} className="min-w-0 flex-1" role="search">
            <label htmlFor="workspace-search" className="sr-only">
              Search tickets and repositories
            </label>
            <div className="relative w-full max-w-xl">
              <IconSearch />
              <input
                id="workspace-search"
                ref={searchRef}
                value={searchInput}
                onChange={(event) => setDraft({ base: q, value: event.target.value })}
                placeholder="Search tickets, repositories..."
                className="w-full rounded-full border border-[color:var(--color-border-800)] bg-[color:var(--color-panel-900)] py-2.5 pl-10 pr-16 text-sm text-[color:var(--color-text-100)] outline-none"
              />
              <kbd className="pointer-events-none absolute right-3 top-1/2 hidden -translate-y-1/2 rounded-md border border-[color:var(--color-border-800)] px-1.5 py-0.5 text-[10px] font-medium text-[color:var(--color-text-600)] sm:inline">
                ⌘K
              </kbd>
            </div>
          </form>
          <AttentionMenu />
          <div
            className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#5b46f5] text-xs font-semibold text-white"
            title={username ?? ''}
            aria-label={username ? `Signed in as ${username}` : 'Signed in'}
          >
            {initials}
          </div>
        </header>
        <div className="app-content">
          <Outlet />
        </div>
      </div>
    </div>
  );
}

function AttentionMenu() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const [open, setOpen] = useState(false);
  const [pulse, setPulse] = useState<PulseOverview | null>(null);
  const [exceptions, setExceptions] = useState<ExceptionRecord[]>([]);
  const [approvals, setApprovals] = useState<JobResponse[]>([]);
  const rootRef = useRef<HTMLDivElement>(null);

  async function load() {
    const [overview, openExceptions, waiting] = await Promise.all([
      api.pulseOverview().catch(() => null),
      api.pulseExceptions().catch(() => [] as ExceptionRecord[]),
      api.listJobs({ status: 'AWAITING_APPROVAL', page: 1, pageSize: 8 }).catch(() => null),
    ]);
    setPulse(overview);
    setExceptions(openExceptions);
    setApprovals(waiting?.items ?? []);
  }

  useEffect(() => {
    load();
  }, []);

  useJobEvents(() => {
    load();
  });

  useEffect(() => {
    if (!open) return;
    load();
    function onPointer(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const count = exceptions.length + (pulse?.awaitingApproval ?? approvals.length);

  function openJob(jobId: string) {
    setOpen(false);
    if (pathname === '/dashboard') {
      const next = new URLSearchParams(searchParams);
      next.set('job', jobId);
      setSearchParams(next);
      return;
    }
    navigate(`/dashboard?job=${encodeURIComponent(jobId)}`);
  }

  return (
    <div className="relative" ref={rootRef}>
      <button
        type="button"
        aria-expanded={open}
        aria-label={count > 0 ? `Notifications, ${count} waiting` : 'Notifications'}
        onClick={() => setOpen((value) => !value)}
        className="relative grid h-10 w-10 place-items-center rounded-full border border-[color:var(--color-border-800)] bg-[color:var(--color-panel-900)] text-[color:var(--color-text-400)] hover:text-[color:var(--color-text-100)]"
      >
        <IconBell />
        {count > 0 && <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-[#e11d48]" />}
      </button>
      {open && (
        <div className="absolute right-0 z-30 mt-2 w-80 overflow-hidden rounded-2xl border border-[color:var(--color-border-800)] bg-[color:var(--color-panel-900)] shadow-xl">
          <div className="border-b border-[color:var(--color-border-800)] px-4 py-3 text-sm font-semibold">
            Needs attention
          </div>
          <div className="max-h-96 overflow-y-auto">
            {approvals.length === 0 && exceptions.length === 0 && (
              <p className="px-4 py-6 text-sm text-[color:var(--color-text-400)]">Nothing needs attention.</p>
            )}
            {approvals.length > 0 && (
              <section className="px-2 py-2">
                <p className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wide text-[color:var(--color-text-600)]">
                  Awaiting approval ({pulse?.awaitingApproval ?? approvals.length})
                </p>
                {approvals.map((job) => (
                  <button
                    key={job.id}
                    type="button"
                    onClick={() => openJob(job.id)}
                    className="block w-full rounded-xl px-2 py-2 text-left hover:bg-[color:var(--color-text-100)]/5"
                  >
                    <span className="block text-sm font-medium">{job.ticketTitle || job.ticketId}</span>
                    <span className="block text-xs text-[color:var(--color-text-400)]">{job.ticketId}</span>
                  </button>
                ))}
              </section>
            )}
            {exceptions.length > 0 && (
              <section className="px-2 py-2">
                <p className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wide text-[color:var(--color-text-600)]">
                  Exceptions
                </p>
                {exceptions.map((exception) => (
                  <div key={exception.id} className="rounded-xl px-2 py-2 hover:bg-[color:var(--color-text-100)]/5">
                    <button type="button" onClick={() => openJob(exception.jobId)} className="block w-full text-left">
                      <span className="block text-sm">{exception.message}</span>
                      <span className="mt-0.5 block font-mono-brand text-[10px] text-[color:var(--color-text-600)]">
                        {exception.kind}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await api.resolveException(exception.id);
                        setExceptions((list) => list.filter((item) => item.id !== exception.id));
                        api.pulseOverview().then(setPulse).catch(() => {});
                      }}
                      className="mt-1 text-xs font-semibold text-[color:var(--color-accent-primary)]"
                    >
                      Resolve
                    </button>
                  </div>
                ))}
              </section>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function initialsFor(username: string | null): string {
  const initials = (username ?? '?')
    .split(/[\s._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');
  return initials || 'CH';
}

function IconHome() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
      <path d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-5v-6H10v6H5a1 1 0 0 1-1-1v-9.5Z" />
    </svg>
  );
}

function IconFolder() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
      <path d="M3 7.5A2.5 2.5 0 0 1 5.5 5H9l2 2h7.5A2.5 2.5 0 0 1 21 9.5v7A2.5 2.5 0 0 1 18.5 19h-13A2.5 2.5 0 0 1 3 16.5v-9Z" />
    </svg>
  );
}

function IconBoard() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M8 4v16M16 4v16" />
    </svg>
  );
}

function IconSliders() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
      <path d="M4 7h16M4 12h16M4 17h16" />
      <circle cx="8" cy="7" r="2" fill="currentColor" stroke="none" />
      <circle cx="15" cy="12" r="2" fill="currentColor" stroke="none" />
      <circle cx="10" cy="17" r="2" fill="currentColor" stroke="none" />
    </svg>
  );
}

function IconBook() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
      <path d="M5 4.5h6.5A2.5 2.5 0 0 1 14 7v12.5H7.5A2.5 2.5 0 0 0 5 22V4.5Z" />
      <path d="M19 4.5h-6.5A2.5 2.5 0 0 0 10 7v12.5h6.5A2.5 2.5 0 0 1 19 22V4.5Z" />
    </svg>
  );
}

function IconShield() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
      <path d="M12 3 5 6v6c0 4.2 2.8 7.4 7 9 4.2-1.6 7-4.8 7-9V6l-7-3Z" />
      <path d="m9 12 2 2 4-4" />
    </svg>
  );
}

function IconSearch() {
  return (
    <svg
      className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[color:var(--color-text-600)]"
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      aria-hidden
    >
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
  );
}

function IconBell() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
      <path d="M6 9a6 6 0 1 1 12 0c0 7 3 7 3 9H3c0-2 3-2 3-9" />
      <path d="M10 20a2 2 0 0 0 4 0" />
    </svg>
  );
}
