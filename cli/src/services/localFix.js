import { runGptFixer } from '../../../job-runner/src/lib/gptFixer.js';
import {
  buildFixPrompt,
  buildPlanPrompt,
  extractChangePlan,
  ticketTooVague,
  vagueTicketQuestion,
} from '../../../job-runner/src/lib/prompt.js';
import { runSecurityScans } from '../../../job-runner/src/lib/securityScan.js';
import { chatFor, runLocalClaude } from './modelClient.js';
import { modelReady } from './credentials.js';
import { redactCli } from './redact.js';
import { runProjectChecks } from './verifyLocal.js';
import { changedFiles } from './worktree.js';

function serviceDirs(project, worktreePath) {
  return [{
    service: {
      name: project.name,
      architectureMd: '',
      buildCommand: project.buildCommand || '',
      testCommand: project.testCommand || '',
    },
    dir: worktreePath,
  }];
}

async function runFixer({ cwd, prompt, credentials, onLog }) {
  if (!modelReady(credentials)) {
    throw new Error('No model login is configured. Run ch init.');
  }
  if (credentials.provider === 'claude' || credentials.provider === 'claude-login') {
    return runLocalClaude({ cwd, prompt, credentials, onLog });
  }
  return runGptFixer({
    cwd,
    prompt,
    chat: chatFor(credentials),
    onLog,
  });
}

export async function planFix({ project, ticket, worktreePath, credentials, onLog }) {
  const task = {
    projectName: project.name,
    ticketId: ticket.key,
    ticketTitle: ticket.title,
    ticketDescription: ticket.description,
  };
  if (ticketTooVague(task)) {
    return { needsInput: vagueTicketQuestion(task) };
  }
  const output = await runFixer({
    cwd: worktreePath,
    prompt: buildPlanPrompt(task, serviceDirs(project, worktreePath), 'MEDIUM'),
    credentials,
    onLog,
  });
  const needsInput = String(output || '').match(/^NEEDS_INPUT:\s*(.+)$/mi);
  if (needsInput) {
    return { needsInput: needsInput[1].trim() };
  }
  return { plan: extractChangePlan(output), raw: output };
}

export async function applyFix({ project, ticket, worktreePath, credentials, approvedChangePlan, onLog }) {
  const task = {
    projectName: project.name,
    ticketId: ticket.key,
    ticketTitle: ticket.title,
    ticketDescription: ticket.description,
    approvedChangePlan,
  };
  const output = await runFixer({
    cwd: worktreePath,
    prompt: buildFixPrompt(task, serviceDirs(project, worktreePath), 'MEDIUM'),
    credentials,
    onLog,
  });
  const needsInput = String(output || '').match(/^NEEDS_INPUT:\s*(.+)$/mi);
  if (needsInput) {
    return { needsInput: needsInput[1].trim() };
  }

  const files = await changedFiles(worktreePath);
  if (files.length === 0) {
    throw new Error('The fixer made no changes.');
  }

  const checks = await runProjectChecks(project, worktreePath);
  if (!project.testCommand) {
    checks.push({ label: 'test', skipped: true });
  }

  const scan = await runSecurityScans(worktreePath, project.name);
  if (!scan.ok) {
    throw new Error(`Security scan failed:\n${redactCli(scan.summary || '')}`);
  }

  return {
    files,
    checks,
    scanSummary: scan.summary || '',
    summary: redactCli(output || ''),
  };
}
