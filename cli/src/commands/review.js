import { readActiveJob, saveJob } from '../services/jobs.js';
import { findProjectByPath } from '../services/projectRegistry.js';
import { worktreeDiff, removeTicketWorktree } from '../services/worktree.js';
import { runProjectChecks } from '../services/verifyLocal.js';
import { ask } from '../services/prompt.js';
import { commitPushAndOpenPr, reviewPublish } from '../services/publish.js';
import { redactCli } from '../services/redact.js';

async function requireJob() {
  const job = await readActiveJob();
  if (!job || job.status === 'rolled_back') {
    throw new Error('No active local job. Run ch fix <ticket-id>.');
  }
  return job;
}

export async function statusCommand() {
  const job = await readActiveJob();
  if (!job) {
    console.log('No active local job.');
    return;
  }
  console.log(`Ticket   : ${job.ticketId}`);
  console.log(`Status   : ${job.status}`);
  console.log(`Project  : ${job.projectPath}`);
  console.log(`Worktree : ${job.worktreePath}`);
  console.log(`Branch   : ${job.branch}`);
  if (job.question) console.log(`Question : ${job.question}`);
  if (job.error) console.log(`Error    : ${job.error}`);
  if (job.prUrl) console.log(`PR       : ${job.prUrl}`);
  if (job.changedFiles?.length) {
    console.log('Files:');
    for (const file of job.changedFiles) console.log(`- ${file}`);
  }
}

export async function diffCommand() {
  const job = await requireJob();
  const diff = await worktreeDiff(job.worktreePath, job.baseBranch);
  console.log(diff.status || 'No changes');
  console.log('');
  console.log(diff.diff || '(no diff)');
}

export async function testCommand() {
  const job = await requireJob();
  const project = await findProjectByPath(job.projectPath);
  if (!project) {
    throw new Error('The job project is no longer registered.');
  }
  if (!project.buildCommand && !project.testCommand) {
    console.log('No build or test command is configured. Run ch open --build <cmd> --test <cmd>.');
    return;
  }
  const results = await runProjectChecks(project, job.worktreePath);
  for (const result of results) {
    console.log(`${result.label} exited ${result.code}`);
  }
}

export async function rollbackCommand() {
  const job = await requireJob();
  await removeTicketWorktree({
    repoPath: job.projectPath,
    worktreePath: job.worktreePath,
    branch: job.branch,
    pushed: job.pushed,
  });
  await saveJob({ ...job, status: 'rolled_back', updatedAt: new Date().toISOString() });
  console.log(`Removed the local worktree for ${job.ticketId}.`);
  if (job.pushed) {
    console.log('The branch was already pushed, so the remote branch was left in place.');
  }
}

export async function prCommand() {
  const job = await requireJob();
  if (job.status !== 'ready_for_review') {
    throw new Error(`This job is ${job.status}. A pull request can be opened only after a successful fix review.`);
  }
  const project = await findProjectByPath(job.projectPath);
  if (!project) {
    throw new Error('The job project is no longer registered.');
  }

  const review = await reviewPublish({ worktreePath: job.worktreePath, projectName: project.name });
  console.log('Files to publish:');
  console.log(review.summary || '(no files)');
  const confirm = await ask('\nPush this branch and open a GitHub pull request? Type yes to continue: ');
  let confirmSensitive = '';
  if (review.sensitive) {
    console.log('\nThis change set needs a second confirmation.');
    confirmSensitive = await ask('Type yes to publish these sensitive paths: ');
  }

  const published = await commitPushAndOpenPr({
    job,
    project,
    ticket: { key: job.ticketId, title: job.ticketTitle, description: job.ticketDescription },
    confirm,
    confirmSensitive,
  });

  await saveJob({
    ...job,
    status: 'pr_created',
    pushed: true,
    prUrl: published.prUrl,
    changedFiles: published.files,
    updatedAt: new Date().toISOString(),
  });
  console.log(`Pull request: ${redactCli(published.prUrl)}`);
}
