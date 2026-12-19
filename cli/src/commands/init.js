import { parseArgs, flag } from '../services/args.js';
import { ask } from '../services/prompt.js';
import {
  assertProvider,
  readCredentials,
  writeCredentials,
} from '../services/credentials.js';
import { redactCli } from '../services/redact.js';

const PROVIDER_HELP = [
  'claude-login',
  'claude',
  'openai',
  'azure',
  'openai-compatible',
].join(', ');

async function valueOrAsk(flags, name, question, hidden = false) {
  const fromFlag = flag(flags, name);
  if (fromFlag) {
    return fromFlag;
  }
  return ask(question, { hidden });
}

export async function initCommand(argv) {
  const { flags } = parseArgs(argv);
  const existing = await readCredentials();

  const jiraBaseUrl = await valueOrAsk(flags, 'jira-url', 'Jira base URL (https://your-site.atlassian.net): ');
  const jiraEmail = await valueOrAsk(flags, 'jira-email', 'Jira email: ');
  const jiraApiToken = flag(flags, 'jira-token') || await ask('Jira API token: ', { hidden: true });
  const jiraProjectKey = await valueOrAsk(flags, 'jira-project', 'Jira project key: ');

  let provider = flag(flags, 'provider') || existing.provider || '';
  if (!provider) {
    provider = await ask(`Model provider (${PROVIDER_HELP}): `);
  }
  assertProvider(provider);

  const next = {
    jiraBaseUrl: jiraBaseUrl.replace(/\/+$/, ''),
    jiraEmail,
    jiraApiToken: jiraApiToken || existing.jiraApiToken || '',
    jiraProjectKey: jiraProjectKey.toUpperCase(),
    provider,
  };

  if (!next.jiraBaseUrl.startsWith('https://')) {
    throw new Error('Jira base URL must start with https://');
  }
  if (!next.jiraEmail || !next.jiraApiToken || !next.jiraProjectKey) {
    throw new Error('Jira email, API token, and project key are required.');
  }

  if (provider === 'claude-login') {
    console.log('Using the local Claude Code login. ANTHROPIC_API_KEY will not be set for fixes.');
  } else if (provider === 'claude' || provider === 'openai') {
    next.apiKey = flag(flags, 'api-key') || await ask('API key: ', { hidden: true }) || existing.apiKey || '';
    next.model = flag(flags, 'model') || await ask(provider === 'claude' ? 'Claude model (optional, press enter to use the CLI default): ' : 'OpenAI model: ');
    if (provider === 'openai' && !next.model) {
      throw new Error('OpenAI model is required.');
    }
    if (!next.apiKey) {
      throw new Error('API key is required.');
    }
    if (provider === 'openai') {
      next.baseUrl = 'https://api.openai.com/v1';
    }
  } else if (provider === 'azure') {
    next.azureEndpoint = flag(flags, 'azure-endpoint') || await ask('Azure OpenAI endpoint: ');
    next.azureDeployment = flag(flags, 'azure-deployment') || await ask('Azure OpenAI deployment: ');
    next.azureApiVersion = flag(flags, 'azure-api-version') || existing.azureApiVersion || '2025-01-01-preview';
    next.apiKey = flag(flags, 'api-key') || await ask('Azure OpenAI API key: ', { hidden: true }) || existing.apiKey || '';
    if (!next.azureEndpoint || !next.azureDeployment || !next.apiKey) {
      throw new Error('Azure endpoint, deployment, and API key are required.');
    }
  } else if (provider === 'openai-compatible') {
    next.baseUrl = flag(flags, 'base-url') || await ask('OpenAI-compatible base URL: ');
    next.model = flag(flags, 'model') || await ask('Model name: ');
    const local = /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\/?/i.test(next.baseUrl);
    next.apiKey = flag(flags, 'api-key') || (local ? '' : await ask('API key: ', { hidden: true })) || existing.apiKey || '';
    if (!next.baseUrl || !next.model || (!next.apiKey && !local)) {
      throw new Error('Base URL, model, and API key are required.');
    }
  }

  await writeCredentials(next);
  console.log('\nSaved local CodeHealer credentials.');
  console.log(`Jira     : ${next.jiraBaseUrl} (${next.jiraProjectKey})`);
  console.log(`Provider : ${next.provider}`);
  console.log('Secrets are stored only in the local CodeHealer config directory.');
}

export async function logoutCommand() {
  const { clearCredentials } = await import('../services/credentials.js');
  await clearCredentials();
  console.log('Local CodeHealer credentials deleted.');
}

export function describeModel(credentials) {
  if (!credentials.provider) {
    return 'No model provider configured. Run ch init.';
  }
  const lines = [`Provider : ${credentials.provider}`];
  if (credentials.model) lines.push(`Model    : ${credentials.model}`);
  if (credentials.baseUrl) lines.push(`Base URL : ${credentials.baseUrl}`);
  if (credentials.azureEndpoint) lines.push(`Endpoint : ${credentials.azureEndpoint}`);
  if (credentials.azureDeployment) lines.push(`Deploy   : ${credentials.azureDeployment}`);
  if (credentials.provider === 'claude-login') {
    lines.push('Auth     : Claude Code login');
  } else {
    lines.push(`Auth     : ${credentials.apiKey ? 'key stored' : 'no key stored'}`);
  }
  return redactCli(lines.join('\n'));
}
