import fs from 'node:fs/promises';
import path from 'node:path';
import { runGit } from './gitService.js';

export function ticketBranch(ticketId) {
  const safe = String(ticketId).replace(/[^A-Za-z0-9._-]/g, '-');
  return `codehealer/${safe}`;
}

export function worktreePathFor(repoPath, ticketId) {
  const safe = String(ticketId).replace(/[^A-Za-z0-9._-]/g, '-');
  return path.join(path.dirname(repoPath), `${path.basename(repoPath)}-codehealer-${safe}`);
}

async function exists(target) {
  try {
    await fs.access(target);
    return true;
  } catch {
    return false;
  }
}

async function branchExists(repoPath, branch) {
  try {
    await runGit(repoPath, ['show-ref', '--verify', '--quiet', `refs/heads/${branch}`]);
    return true;
  } catch {
    return false;
  }
}

export async function createTicketWorktree({ repoPath, baseBranch, ticketId }) {
  if (!baseBranch || baseBranch === '(detached HEAD)') {
    throw new Error('Register the project on a branch before starting a fix.');
  }

  const branch = ticketBranch(ticketId);
  const worktreePath = worktreePathFor(repoPath, ticketId);

  if (await exists(worktreePath)) {
    throw new Error(`Worktree already exists at ${worktreePath}. Run ch status or ch rollback.`);
  }
  if (await branchExists(repoPath, branch)) {
    throw new Error(`Branch ${branch} already exists. Run ch rollback before starting this ticket again.`);
  }

  await runGit(repoPath, ['rev-parse', '--verify', baseBranch]);
  await runGit(repoPath, ['worktree', 'add', '-b', branch, worktreePath, baseBranch]);
  return { branch, worktreePath };
}

export async function removeTicketWorktree({ repoPath, worktreePath, branch, pushed }) {
  if (worktreePath && await exists(worktreePath)) {
    await runGit(repoPath, ['worktree', 'remove', '--force', worktreePath]);
  }
  if (!pushed && branch && await branchExists(repoPath, branch)) {
    await runGit(repoPath, ['branch', '-D', branch]);
  }
}

export async function changedFiles(worktreePath) {
  const status = await runGit(worktreePath, ['status', '--porcelain']);
  return status
    .split('\n')
    .map((line) => line.slice(3).trim())
    .filter(Boolean)
    .map((name) => {
      const arrow = name.lastIndexOf(' -> ');
      return arrow === -1 ? name : name.slice(arrow + 4);
    });
}

export async function worktreeDiff(worktreePath, baseBranch) {
  const status = await runGit(worktreePath, ['status', '--short']);
  const diff = await runGit(worktreePath, ['diff', baseBranch]);
  return { status, diff };
}
