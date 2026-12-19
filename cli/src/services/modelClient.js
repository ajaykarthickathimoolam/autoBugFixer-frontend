import { spawn } from 'node:child_process';
import { azureChat } from '../../../job-runner/src/lib/azureOpenAi.js';
import { openaiChat } from '../../../job-runner/src/lib/openaiChat.js';
import { redactCli } from './redact.js';

const DEFAULT_BASES = {
  openai: 'https://api.openai.com/v1',
};

export function claudeChildEnv({ provider, apiKey, home, pathEnv, sourceEnv = process.env }) {
  const env = {
    PATH: pathEnv || sourceEnv.PATH || '',
    HOME: home,
    LANG: sourceEnv.LANG || 'C.UTF-8',
    USER: sourceEnv.USER || '',
  };
  if (provider === 'claude' && apiKey) {
    env.ANTHROPIC_API_KEY = apiKey;
  }
  return env;
}

export function chatFor(credentials) {
  const provider = credentials.provider;
  if (provider === 'azure') {
    return (args) => azureChat({
      endpoint: credentials.azureEndpoint,
      apiKey: credentials.apiKey,
      apiVersion: credentials.azureApiVersion || '2025-01-01-preview',
      deployment: credentials.azureDeployment,
      messages: args.messages,
      tools: args.tools,
    });
  }

  const baseUrl = credentials.baseUrl || DEFAULT_BASES[provider];
  return (args) => openaiChat({
    baseUrl,
    apiKey: credentials.apiKey || '',
    model: credentials.model,
    messages: args.messages,
    tools: args.tools,
  });
}

export async function testModel(credentials) {
  const provider = credentials.provider;
  if (provider === 'claude' || provider === 'claude-login') {
    return testClaude(credentials);
  }
  const chat = chatFor(credentials);
  const reply = await chat({
    messages: [{ role: 'user', content: 'Reply with the single word ok.' }],
  });
  const text = (reply.content || '').trim();
  if (!text) {
    throw new Error('The model returned an empty reply.');
  }
  return text.slice(0, 200);
}

function testClaude(credentials) {
  const env = claudeChildEnv({
    provider: credentials.provider,
    apiKey: credentials.apiKey,
    home: process.env.HOME,
    pathEnv: process.env.PATH,
  });
  return new Promise((resolve, reject) => {
    const child = spawn(
      'claude',
      ['-p', 'Reply with the single word ok.', '--output-format', 'text'],
      { env, stdio: ['ignore', 'pipe', 'pipe'] }
    );
    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => {
      child.kill('SIGTERM');
      reject(new Error('Claude CLI timed out.'));
    }, 60_000);
    child.stdout.on('data', (chunk) => {
      stdout += chunk.toString();
    });
    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
    });
    child.on('error', (error) => {
      clearTimeout(timer);
      reject(new Error(error.code === 'ENOENT' ? 'Claude CLI is not installed or not on PATH.' : error.message));
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      const output = redactCli(`${stdout}\n${stderr}`.trim());
      if (code !== 0) {
        reject(new Error(output || `Claude CLI exited with code ${code}`));
        return;
      }
      resolve((stdout || output).trim().slice(0, 200));
    });
  });
}

export async function runLocalClaude({ cwd, prompt, credentials, onLog }) {
  const env = claudeChildEnv({
    provider: credentials.provider,
    apiKey: credentials.provider === 'claude' ? credentials.apiKey : '',
    home: process.env.HOME,
    pathEnv: process.env.PATH,
  });

  return new Promise((resolve, reject) => {
    const child = spawn(
      'claude',
      ['-p', prompt, '--permission-mode', 'acceptEdits', '--output-format', 'text'],
      { cwd, env, stdio: ['ignore', 'pipe', 'pipe'] }
    );
    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => {
      child.kill('SIGTERM');
      reject(new Error('Claude CLI timed out.'));
    }, 20 * 60 * 1000);
    child.stdout.on('data', (chunk) => {
      const text = chunk.toString();
      stdout += text;
      if (onLog) onLog(redactCli(text));
    });
    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
    });
    child.on('error', (error) => {
      clearTimeout(timer);
      reject(new Error(error.code === 'ENOENT' ? 'Claude CLI is not installed or not on PATH.' : error.message));
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      const output = `${stdout}${stderr}`;
      if (code !== 0) {
        reject(new Error(`Claude CLI exited with code ${code}: ${redactCli(output).slice(-2000)}`));
        return;
      }
      resolve(stdout);
    });
  });
}
