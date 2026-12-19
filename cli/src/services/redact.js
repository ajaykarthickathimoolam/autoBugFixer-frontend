import { redactSecrets } from '../../../job-runner/src/lib/redact.js';

export function redactCli(text) {
  return redactSecrets(text)
    .replace(/\bsk-(?:ant-|proj-)?[A-Za-z0-9_-]{8,}\b/g, 'sk-***')
    .replace(/\bAIza[A-Za-z0-9_-]{8,}\b/g, 'AIza***');
}
