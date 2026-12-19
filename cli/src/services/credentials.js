import fs from 'node:fs/promises';
import path from 'node:path';
import { configDir } from './home.js';

const PROVIDERS = new Set([
  'claude-login',
  'claude',
  'openai',
  'azure',
  'openai-compatible',
]);

function credentialsFile() {
  return path.join(configDir(), 'credentials.json');
}

export function credentialsPath() {
  return credentialsFile();
}

export async function readCredentials() {
  try {
    const content = await fs.readFile(credentialsFile(), 'utf8');
    const parsed = JSON.parse(content);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('Credentials file must contain an object.');
    }
    return parsed;
  } catch (error) {
    if (error.code === 'ENOENT') {
      return {};
    }
    throw error;
  }
}

export async function writeCredentials(credentials) {
  await fs.mkdir(configDir(), { recursive: true, mode: 0o700 });
  const file = credentialsFile();
  await fs.writeFile(file, `${JSON.stringify(credentials, null, 2)}\n`, {
    encoding: 'utf8',
    mode: 0o600,
  });
  await fs.chmod(file, 0o600);
  return credentials;
}

export async function clearCredentials() {
  await fs.rm(credentialsFile(), { force: true });
}

export function assertProvider(provider) {
  if (!PROVIDERS.has(provider)) {
    throw new Error(
      'Provider must be claude-login, claude, openai, azure, or openai-compatible.'
    );
  }
}

export function modelReady(credentials) {
  const provider = credentials.provider;
  if (provider === 'claude-login') {
    return true;
  }
  if (provider === 'claude' || provider === 'openai') {
    return Boolean(credentials.apiKey && credentials.model);
  }
  if (provider === 'azure') {
    return Boolean(
      credentials.azureEndpoint &&
      credentials.azureDeployment &&
      credentials.apiKey
    );
  }
  if (provider === 'openai-compatible') {
    const local = /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//i.test(
      `${credentials.baseUrl || ''}/`
    );
    return Boolean(credentials.baseUrl && credentials.model && (credentials.apiKey || local));
  }
  return false;
}

export function jiraReady(credentials) {
  return Boolean(
    credentials.jiraBaseUrl &&
    credentials.jiraEmail &&
    credentials.jiraApiToken &&
    credentials.jiraProjectKey
  );
}
