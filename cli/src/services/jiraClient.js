const ISSUE_KEY = /^[A-Z][A-Z0-9]+-\d+$/i;

export function requireIssueKey(value) {
  const key = String(value || '').trim().toUpperCase();
  if (!ISSUE_KEY.test(key)) {
    throw new Error('Ticket id must look like PROJ-123.');
  }
  return key;
}

export function flattenAdf(node) {
  if (node == null) {
    return '';
  }
  if (typeof node === 'string') {
    return node;
  }
  if (Array.isArray(node)) {
    return node.map(flattenAdf).filter(Boolean).join('\n');
  }
  if (typeof node !== 'object') {
    return '';
  }
  if (node.type === 'text') {
    return node.text || '';
  }
  if (node.type === 'hardBreak') {
    return '\n';
  }
  const inner = flattenAdf(node.content || []);
  if (node.type === 'paragraph' || node.type === 'heading' || node.type === 'listItem' || node.type === 'codeBlock') {
    return inner;
  }
  return inner;
}

function normalizeBaseUrl(baseUrl) {
  const url = String(baseUrl || '').trim().replace(/\/+$/, '');
  if (!url.startsWith('https://')) {
    throw new Error('Jira base URL must start with https://');
  }
  return url;
}

function authHeader(email, token) {
  return `Basic ${Buffer.from(`${email}:${token}`).toString('base64')}`;
}

async function jiraFetch(credentials, pathname, { method = 'GET', body } = {}) {
  const base = normalizeBaseUrl(credentials.jiraBaseUrl);
  const response = await fetch(`${base}${pathname}`, {
    method,
    headers: {
      Authorization: authHeader(credentials.jiraEmail, credentials.jiraApiToken),
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(30_000),
  });
  const raw = await response.text();
  if (!response.ok) {
    throw new Error(`Jira HTTP ${response.status}: ${raw.slice(0, 400)}`);
  }
  return raw ? JSON.parse(raw) : {};
}

function toTicket(issue) {
  const fields = issue.fields || {};
  return {
    key: issue.key || '',
    title: fields.summary || '',
    description: flattenAdf(fields.description).trim(),
    status: fields.status?.name || '',
    assignee: fields.assignee?.displayName || '',
  };
}

export async function listAssignedTickets(credentials) {
  const projectKey = String(credentials.jiraProjectKey || '').replace(/"/g, '');
  if (!projectKey) {
    throw new Error('Jira project key is not configured. Run ch init.');
  }
  const jql = `project = "${projectKey}" AND assignee = currentUser() AND statusCategory != Done ORDER BY updated DESC`;
  const body = await jiraFetch(credentials, '/rest/api/3/search/jql', {
    method: 'POST',
    body: {
      jql,
      maxResults: 50,
      fields: ['summary', 'description', 'status', 'assignee'],
    },
  });
  return (body.issues || []).map(toTicket);
}

export async function fetchTicket(credentials, issueKey) {
  const key = requireIssueKey(issueKey);
  const issue = await jiraFetch(
    credentials,
    `/rest/api/3/issue/${key}?fields=summary,description,status,assignee`
  );
  return toTicket(issue);
}
