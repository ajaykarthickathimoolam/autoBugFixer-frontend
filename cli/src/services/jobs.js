import fs from 'node:fs/promises';
import path from 'node:path';
import { configDir } from './home.js';
import { readConfig, writeConfig } from './projectRegistry.js';

function jobsDir() {
  return path.join(configDir(), 'jobs');
}

function jobFile(ticketId) {
  const safe = String(ticketId).replace(/[^A-Za-z0-9._-]/g, '-');
  return path.join(jobsDir(), `${safe}.json`);
}

export async function saveJob(job) {
  await fs.mkdir(jobsDir(), { recursive: true, mode: 0o700 });
  const file = jobFile(job.ticketId);
  await fs.writeFile(file, `${JSON.stringify(job, null, 2)}\n`, { encoding: 'utf8', mode: 0o600 });
  await fs.chmod(file, 0o600);
  const config = await readConfig();
  config.activeJob = job.ticketId;
  await writeConfig(config);
  return job;
}

export async function readJob(ticketId) {
  try {
    return JSON.parse(await fs.readFile(jobFile(ticketId), 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') {
      return null;
    }
    throw error;
  }
}

export async function readActiveJob() {
  const config = await readConfig();
  if (!config.activeJob) {
    return null;
  }
  return readJob(config.activeJob);
}

export async function listJobs() {
  try {
    const names = await fs.readdir(jobsDir());
    const jobs = [];
    for (const name of names.filter((entry) => entry.endsWith('.json'))) {
      jobs.push(JSON.parse(await fs.readFile(path.join(jobsDir(), name), 'utf8')));
    }
    return jobs;
  } catch (error) {
    if (error.code === 'ENOENT') {
      return [];
    }
    throw error;
  }
}
