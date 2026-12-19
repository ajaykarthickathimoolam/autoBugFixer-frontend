import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import path from 'node:path';
import fs from 'node:fs/promises';

const execFileAsync = promisify(execFile);

export async function runGit(directory, args, options = {}) {
  try {
    const { stdout } = await execFileAsync(
      'git',
      ['-C', directory, ...args],
      {
        encoding: 'utf8',
        timeout: options.timeoutMs || 30000,
        maxBuffer: 8 * 1024 * 1024,
        env: options.env,
      }
    );
    return stdout.trimEnd();
  } catch (error) {
    throw new Error(
      error.code === 'ENOENT'
        ? 'Git is not installed or is not available in PATH.'
        : (error.stderr || '').trim() || error.message
    );
  }
}

export async function inspectRepository(inputPath = process.cwd()) {
  const requestedPath = path.resolve(inputPath);

  const stats = await fs.stat(requestedPath);

  if (!stats.isDirectory()) {
    throw new Error('The supplied path is not a directory.');
  }

  const root = await runGit(requestedPath, ['rev-parse', '--show-toplevel']);
  const branch = await runGit(root, ['branch', '--show-current']);
  const status = await runGit(root, ['status', '--short', '--branch']);

  let remoteUrl = '';
  try {
    remoteUrl = await runGit(root, ['remote', 'get-url', 'origin']);
  } catch {
    remoteUrl = '';
  }

  const dirty = status
    .split('\n')
    .some((line) => line && !line.startsWith('##'));

  return {
    path: root,
    branch: branch || '(detached HEAD)',
    status,
    remoteUrl,
    dirty,
  };
}
