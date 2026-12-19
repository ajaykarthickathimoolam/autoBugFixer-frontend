const DEFAULT_TIMEOUT_MS = 180_000;

function stripSlash(url) {
  let value = (url || '').trim();
  while (value.endsWith('/')) {
    value = value.slice(0, -1);
  }
  return value;
}

function extractText(content) {
  if (content == null) {
    return '';
  }
  if (typeof content === 'string') {
    return content;
  }
  if (Array.isArray(content)) {
    return content.map((part) => {
      if (typeof part === 'string') {
        return part;
      }
      return part?.text || part?.content || '';
    }).join('');
  }
  return String(content);
}

function isLocalBase(baseUrl) {
  return /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/|$)/i.test(baseUrl || '');
}

/**
 * OpenAI-compatible chat completions. Used for OpenAI, Groq, Gemini, OpenRouter, and Ollama.
 */
export async function openaiChat({
  baseUrl,
  apiKey,
  model,
  messages,
  tools,
  maxTokens = 16000,
}) {
  const base = stripSlash(baseUrl);
  if (!base || !model) {
    throw new Error('OpenAI-compatible base URL and model are required');
  }
  if (!apiKey && !isLocalBase(base)) {
    throw new Error('An API key is required for this model provider');
  }

  const body = {
    model: model.trim(),
    messages,
    max_tokens: maxTokens,
  };
  if (tools && tools.length > 0) {
    body.tools = tools;
    body.tool_choice = 'auto';
  }

  const headers = { 'Content-Type': 'application/json' };
  if (apiKey) {
    headers.Authorization = `Bearer ${apiKey.trim()}`;
  }

  const res = await fetch(`${base}/chat/completions`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(DEFAULT_TIMEOUT_MS),
  });
  const raw = await res.text();
  if (!res.ok) {
    const snippet = (apiKey ? raw.replace(apiKey.trim(), '***') : raw).slice(0, 800);
    throw new Error(`Model HTTP ${res.status}: ${snippet}`);
  }

  let json;
  try {
    json = JSON.parse(raw);
  } catch {
    throw new Error('Model provider returned non-JSON');
  }
  const choice = json.choices?.[0];
  if (!choice) {
    throw new Error('Model provider returned no choices');
  }
  const message = choice.message || {};
  return {
    content: extractText(message.content),
    toolCalls: Array.isArray(message.tool_calls) ? message.tool_calls : [],
    finishReason: choice.finish_reason || '',
    rawMessage: message,
    usage: json.usage || {},
  };
}
