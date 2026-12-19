import { spawn } from 'node:child_process';

const META = /[;&|`$<>\n]/;

export function commandArgv(command) {
  const text = String(command || '').trim();
  if (!text) {
    return [];
  }
  if (META.test(text)) {
    throw new Error('Build and test commands must be a simple program and arguments, with no shell operators.');
  }
  return text.split(/\s+/);
}

export function runArgv(argv, { cwd, timeoutMs = 15 * 60 * 1000 } = {}) {
  return new Promise((resolve) => {
    const child = spawn(argv[0], argv.slice(1), {
      cwd,
      env: process.env,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => {
      child.kill('SIGTERM');
    }, timeoutMs);
    child.stdout.on('data', (chunk) => {
      stdout += chunk.toString();
    });
    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
    });
    child.on('error', (error) => {
      clearTimeout(timer);
      resolve({ stdout, stderr: error.message, code: 1 });
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      resolve({ stdout, stderr, code: code ?? 1 });
    });
  });
}

export async function runProjectChecks(project, cwd) {
  const results = [];
  for (const [label, command] of [['build', project.buildCommand], ['test', project.testCommand]]) {
    if (!String(command || '').trim()) {
      continue;
    }
    const argv = commandArgv(command);
    const result = await runArgv(argv, { cwd });
    results.push({ label, command, ...result });
    if (result.code !== 0) {
      const output = `${result.stdout}${result.stderr}`.trim().slice(-2000);
      throw new Error(`${label} failed (exit ${result.code})${output ? `\n${output}` : ''}`);
    }
  }
  return results;
}
