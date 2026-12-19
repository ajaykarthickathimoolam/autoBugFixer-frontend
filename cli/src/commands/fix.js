import { jiraReady, modelReady, readCredentials } from '../services/credentials.js';
import { fetchTicket } from '../services/jiraClient.js';
import { resolveProject } from '../services/activeProject.js';
import { readJob, saveJob } from '../services/jobs.js';
import { createTicketWorktree, removeTicketWorktree } from '../services/worktree.js';
import { applyFix, planFix } from '../services/localFix.js';
import { ask, confirmedYes } from '../services/prompt.js';
import { redactCli } from '../services/redact.js';

export async function fixCommand(ticketId) {
  if (!ticketId) {
    throw new Error('Usage: ch fix <ticket-id>');
  }

  const credentials = await readCredentials();
  if (!jiraReady(credentials)) {
    throw new Error('Jira is not configured. Run ch init.');
  }
  if (!modelReady(credentials)) {
    throw new Error('No model login is configured. Run ch init.');
  }

  const project = await resolveProject();
  const ticket = await fetchTicket(credentials, ticketId);
  const existing = await readJob(ticket.key);

  if (existing && existing.status !== 'rolled_back' && existing.status !== 'plan_rejected') {
    throw new Error(`A local job for ${ticket.key} already exists (${existing.status}). Run ch status or ch rollback.`);
  }

  const worktree = await createTicketWorktree({
    repoPath: project.path,
    baseBranch: project.baseBranch || project.branch,
    ticketId: ticket.key,
  });

  let job = await saveJob({
    ticketId: ticket.key,
    ticketTitle: ticket.title,
    ticketDescription: ticket.description,
    projectName: project.name,
    projectPath: project.path,
    worktreePath: worktree.worktreePath,
    branch: worktree.branch,
    baseBranch: project.baseBranch || project.branch,
    status: 'planning',
    changedFiles: [],
    pushed: false,
    updatedAt: new Date().toISOString(),
  });

  console.log(`Worktree : ${worktree.worktreePath}`);
  console.log(`Branch   : ${worktree.branch}`);
  console.log('Planning the fix. The original checkout is not edited.');

  try {
    const planned = await planFix({
      project,
      ticket,
      worktreePath: worktree.worktreePath,
      credentials,
      onLog: (chunk) => process.stdout.write(`${redactCli(chunk)}\n`),
    });

    if (planned.needsInput) {
      job = await saveJob({ ...job, status: 'needs_input', question: planned.needsInput, updatedAt: new Date().toISOString() });
      console.log(`\nNeeds input: ${planned.needsInput}`);
      return;
    }

    console.log('\nChange plan');
    console.log('-----------');
    console.log(planned.plan);
    const approved = await ask('\nApprove this change plan and apply the fix? Type yes to continue: ');
    if (!confirmedYes(approved)) {
      await removeTicketWorktree({
        repoPath: project.path,
        worktreePath: worktree.worktreePath,
        branch: worktree.branch,
        pushed: false,
      });
      await saveJob({ ...job, status: 'plan_rejected', updatedAt: new Date().toISOString() });
      console.log('Plan was not approved. The worktree was removed.');
      return;
    }

    job = await saveJob({
      ...job,
      status: 'fixing',
      changePlan: planned.plan,
      updatedAt: new Date().toISOString(),
    });

    const applied = await applyFix({
      project,
      ticket,
      worktreePath: worktree.worktreePath,
      credentials,
      approvedChangePlan: planned.plan,
      onLog: (chunk) => process.stdout.write(`${redactCli(chunk)}\n`),
    });

    if (applied.needsInput) {
      await saveJob({ ...job, status: 'needs_input', question: applied.needsInput, updatedAt: new Date().toISOString() });
      console.log(`\nNeeds input: ${applied.needsInput}`);
      return;
    }

    await saveJob({
      ...job,
      status: 'ready_for_review',
      changedFiles: applied.files,
      scanSummary: applied.scanSummary,
      updatedAt: new Date().toISOString(),
    });

    console.log('\nFix is ready for review. Nothing was pushed.');
    console.log('Changed files:');
    for (const file of applied.files) {
      console.log(`- ${file}`);
    }
    if (!project.testCommand) {
      console.log('No test command is configured for this project. Tests were not run.');
    }
    console.log('Review with ch diff, then run ch pr when you want to publish.');
  } catch (error) {
    await saveJob({
      ...job,
      status: 'failed',
      error: redactCli(error.message),
      updatedAt: new Date().toISOString(),
    });
    throw error;
  }
}
