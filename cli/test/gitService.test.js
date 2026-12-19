
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

import { inspectRepository } from '../src/services/gitService.js';

test('inspectRepository detects a valid Git repository', async () => {
  const tempDir = await mkdtemp(
    path.join(os.tmpdir(), 'codehealer-test-')
  );

  try {
    execFileSync('git', ['init', '-b', 'main'], {
      cwd: tempDir
    });

    const result = await inspectRepository(tempDir);

    assert.equal(result.path, await (await import("node:fs/promises")).realpath(tempDir));
    assert.equal(result.branch, 'main');
    assert.match(result.status, /main/);
  } finally {
    await rm(tempDir, { recursive: true, force: true });
  }
});

test('inspectRepository rejects a non-Git directory', async () => {
  const tempDir = await mkdtemp(
    path.join(os.tmpdir(), 'codehealer-invalid-')
  );

  try {
    await assert.rejects(
      () => inspectRepository(tempDir),
      /not a git repository/i
    );
  } finally {
    await rm(tempDir, { recursive: true, force: true });
  }
});


