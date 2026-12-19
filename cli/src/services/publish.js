import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createPullRequest } from '../../../job-runner/src/lib/github.js';
import { createGitAuth } from '../../../job-runner/src/lib/gitAuth.js';
import { needsApproval, scopeSummary } from '../../../job-runner/src/lib/scope.js';
import { runGit } from './gitService.js';
import { changedFiles } from './worktree.js';

const execFileAsync = promisify(execFile);

export function prConfirmed(answer) {
  return String(answer || '').trim().toLowerCase() === 'yes';
}

export async function githubToken() {
  try {
    const { stdout } = await execFileAsync('gh', ['auth', 'token'], {
      encoding: 'utf8',
      timeout: 10000,
    });
    const token = stdout.trim().split(/\s+/)[0] || '';
    return /^(gh[pousr]_|github_pat_)/.test(token) ? token : '';
  } catch {
    return '';
  }
}

export async function reviewPublish({ worktreePath, projectName }) {
  const files = await changedFiles(worktreePath);
  const sensitive = needsApproval(files);
  return {
    files,
    sensitive,
    summary: sensitive ? scopeSummary(projectName, files) : files.map((file) => `- ${file}`).join('\n'),
  };
}

export async function commitPushAndOpenPr({
  job,
  project,
  ticket,
  confirm,
  confirmSensitive,
}) {
  if (!prConfirmed(confirm)) {
    throw new Error('Pull request was not created. Type yes to confirm the push.');
  }

  const review = await reviewPublish({ worktreePath: job.worktreePath, projectName: project.name });
  if (review.files.length === 0) {
    const head = await runGit(job.worktreePath, ['rev-parse', '--abbrev-ref', 'HEAD']);
    if (head !== job.branch) {
      throw new Error('No changes are ready to publish.');
    }
  }
  if (review.sensitive && !prConfirmed(confirmSensitive)) {
    throw new Error('This change set touches sensitive paths. Type yes again to confirm.');
  }

  const dirty = await runGit(job.worktreePath, ['status', '--porcelain']);
  if (dirty.trim()) {
    await runGit(job.worktreePath, ['add', '-A']);
    await runGit(job.worktreePath, [
      'commit',
      '-m',
      `Fix ${ticket.key}: ${ticket.title || 'automated fix'}`,
    ]);
  }

  const token = await githubToken();
  let auth = null;
  try {
    if (token) {
      auth = await createGitAuth({ githubPat: token });
      await runGit(job.worktreePath, ['remote', 'set-url', 'origin', auth.resolveUrl(project.remoteUrl)], {
        env: auth.gitEnv,
      });
      await runGit(
        job.worktreePath,
        ['push', '-u', 'origin', `HEAD:refs/heads/${job.branch}`],
        { env: auth.gitEnv, timeoutMs: 120000 }
      );
    } else {
      await runGit(
        job.worktreePath,
        ['push', '-u', 'origin', `HEAD:refs/heads/${job.branch}`],
        { timeoutMs: 120000 }
      );
    }
  } finally {
    if (auth) {
      await auth.cleanup();
    }
  }

  if (!token) {
    throw new Error('Branch was pushed, but opening a pull request needs GitHub CLI login. Run gh auth login.');
  }
  if (!project.remoteUrl) {
    throw new Error('The project has no origin remote URL.');
  }

  const prUrl = await createPullRequest({
    repoUrl: project.remoteUrl,
    head: job.branch,
    base: job.baseBranch,
    title: `Fix ${ticket.key}: ${ticket.title || 'automated fix'}`,
    body: `Automated fix by CodeHealer for ticket ${ticket.key}. Does not merge.\n\n${ticket.description || ''}`,
    pat: token,
  });
  return { prUrl, files: review.files };
}
