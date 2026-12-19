import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

import { inspectRepository } from '../src/services/gitService.js';
import { upsertProject, listProjects } from '../src/services/projectRegistry.js';
import { credentialsPath, readCredentials, writeCredentials } from '../src/services/credentials.js';
import { claudeChildEnv } from '../src/services/modelClient.js';
import { createTicketWorktree, removeTicketWorktree } from '../src/services/worktree.js';
import { prConfirmed } from '../src/services/publish.js';
import { commandArgv } from '../src/services/verifyLocal.js';
import { flattenAdf, requireIssueKey } from '../src/services/jiraClient.js';
import { resolveInside } from '../../job-runner/src/lib/pathPolicy.js';
import { openCommand } from '../src/commands/open.js';
import { findProjectByPath } from '../src/services/projectRegistry.js';

async function withHome(run) {
  const home = await mkdtemp(path.join(os.tmpdir(), 'codehealer-home-'));
  const previous = process.env.CODEHEALER_HOME;
  process.env.CODEHEALER_HOME = home;
  try {
    await run(home);
  } finally {
    if (previous === undefined) {
      delete process.env.CODEHEALER_HOME;
    } else {
      process.env.CODEHEALER_HOME = previous;
    }
    await rm(home, { recursive: true, force: true });
  }
}

function git(cwd, args) {
  execFileSync('git', args, { cwd, stdio: 'pipe' });
}

async function makeRepo() {
  const repo = await mkdtemp(path.join(os.tmpdir(), 'codehealer-repo-'));
  git(repo, ['init', '-b', 'main']);
  git(repo, ['config', 'user.email', 'dev@example.com']);
  git(repo, ['config', 'user.name', 'Dev']);
  await writeFile(path.join(repo, 'README.md'), 'hello\n');
  git(repo, ['add', 'README.md']);
  git(repo, ['commit', '-m', 'init']);
  return repo;
}

test('inspectRepository records the origin remote when one exists', async () => {
  const repo = await makeRepo();
  try {
    git(repo, ['remote', 'add', 'origin', 'https://github.com/example/app.git']);
    const result = await inspectRepository(repo);
    assert.equal(result.branch, 'main');
    assert.equal(result.remoteUrl, 'https://github.com/example/app.git');
    assert.equal(result.dirty, false);
  } finally {
    await rm(repo, { recursive: true, force: true });
  }
});

test('registry stores remote, base branch, and commands under the config home', async () => {
  await withHome(async () => {
    await upsertProject({
      name: 'app',
      path: '/tmp/app',
      branch: 'main',
      baseBranch: 'main',
      remoteUrl: 'https://github.com/example/app.git',
      buildCommand: 'npm run build',
      testCommand: 'npm test',
    });
    const projects = await listProjects();
    assert.equal(projects.length, 1);
    assert.equal(projects[0].remoteUrl, 'https://github.com/example/app.git');
    assert.equal(projects[0].testCommand, 'npm test');
  });
});

test('credentials are written with mode 0600', async () => {
  await withHome(async () => {
    await writeCredentials({
      provider: 'openai',
      apiKey: 'sk-test-secret-value',
      model: 'gpt-test',
    });
    const info = await stat(credentialsPath());
    assert.equal(info.mode & 0o777, 0o600);
    const saved = await readCredentials();
    assert.equal(saved.apiKey, 'sk-test-secret-value');
    const raw = await readFile(credentialsPath(), 'utf8');
    assert.match(raw, /openai/);
  });
});

test('Claude subscription mode does not set ANTHROPIC_API_KEY', () => {
  const env = claudeChildEnv({
    provider: 'claude-login',
    apiKey: 'sk-ant-should-not-be-used',
    home: '/Users/dev',
    pathEnv: '/usr/bin',
    sourceEnv: { ANTHROPIC_API_KEY: 'sk-ant-parent', LANG: 'C' },
  });
  assert.equal(env.HOME, '/Users/dev');
  assert.equal(env.ANTHROPIC_API_KEY, undefined);
});

test('Claude API key mode sets the key only for that provider', () => {
  const env = claudeChildEnv({
    provider: 'claude',
    apiKey: 'sk-ant-local',
    home: '/Users/dev',
    pathEnv: '/usr/bin',
  });
  assert.equal(env.ANTHROPIC_API_KEY, 'sk-ant-local');
});

test('worktree leaves a dirty original checkout unchanged', async () => {
  const repo = await makeRepo();
  try {
    await writeFile(path.join(repo, 'local.txt'), 'developer work\n');
    const created = await createTicketWorktree({
      repoPath: repo,
      baseBranch: 'main',
      ticketId: 'KAN-123',
    });
    const original = await readFile(path.join(repo, 'local.txt'), 'utf8');
    assert.equal(original, 'developer work\n');
    await assert.rejects(() => readFile(path.join(created.worktreePath, 'local.txt'), 'utf8'));
    const originalStatus = execFileSync('git', ['status', '--porcelain'], { cwd: repo, encoding: 'utf8' });
    assert.match(originalStatus, /local\.txt/);
    const worktreeBranch = execFileSync('git', ['branch', '--show-current'], {
      cwd: created.worktreePath,
      encoding: 'utf8',
    }).trim();
    assert.equal(worktreeBranch, 'codehealer/KAN-123');
    await removeTicketWorktree({
      repoPath: repo,
      worktreePath: created.worktreePath,
      branch: created.branch,
      pushed: false,
    });
  } finally {
    await rm(repo, { recursive: true, force: true });
    await rm(`${repo}-codehealer-KAN-123`, { recursive: true, force: true });
  }
});

test('path policy rejects secret files inside the worktree', async () => {
  const repo = await makeRepo();
  try {
    await writeFile(path.join(repo, '.env'), 'TOKEN=secret\n');
    await assert.rejects(() => resolveInside(repo, '.env'), /not available to the model/);
    await assert.rejects(() => resolveInside(repo, '../outside.txt'), /escapes workspace/);
  } finally {
    await rm(repo, { recursive: true, force: true });
  }
});

test('pull request confirmation requires the word yes', () => {
  assert.equal(prConfirmed('yes'), true);
  assert.equal(prConfirmed('YES'), true);
  assert.equal(prConfirmed('y'), false);
  assert.equal(prConfirmed(''), false);
  assert.equal(prConfirmed('no'), false);
});

test('configured commands reject shell operators', () => {
  assert.deepEqual(commandArgv('npm test'), ['npm', 'test']);
  assert.throws(() => commandArgv('npm test && rm -rf /'), /shell operators/);
});

test('ch open with no path registers the current repo folder', async () => {
  const repo = await makeRepo();
  const previousCwd = process.cwd();
  try {
    await withHome(async () => {
      process.chdir(repo);
      await openCommand(['--test', 'npx tsc --noEmit']);
      const saved = await findProjectByPath(await inspectRepository(repo).then((item) => item.path));
      assert.equal(saved.testCommand, 'npx tsc --noEmit');
      assert.equal(saved.path, await inspectRepository(repo).then((item) => item.path));
    });
  } finally {
    process.chdir(previousCwd);
    await rm(repo, { recursive: true, force: true });
  }
});

test('Jira helpers flatten ADF and validate ticket ids', () => {
  assert.equal(requireIssueKey('kan-9'), 'KAN-9');
  assert.throws(() => requireIssueKey('nope'), /PROJ-123/);
  const text = flattenAdf({
    type: 'doc',
    content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Login fails' }] }],
  });
  assert.equal(text, 'Login fails');
});
