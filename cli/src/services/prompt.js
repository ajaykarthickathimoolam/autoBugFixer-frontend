import readline from 'node:readline/promises';
import { stdin, stdout } from 'node:process';

export async function ask(question, { hidden = false } = {}) {
  if (!stdin.isTTY) {
    throw new Error('This command needs an interactive terminal, or the matching --flags.');
  }

  if (!hidden) {
    const rl = readline.createInterface({ input: stdin, output: stdout });
    try {
      return (await rl.question(question)).trim();
    } finally {
      rl.close();
    }
  }

  stdout.write(question);
  return new Promise((resolve, reject) => {
    const chunks = [];
    const onData = (chunk) => {
      const text = chunk.toString('utf8');
      if (text === '\u0003') {
        cleanup();
        reject(new Error('Cancelled.'));
        return;
      }
      if (text === '\r' || text === '\n' || text === '\r\n') {
        cleanup();
        stdout.write('\n');
        resolve(chunks.join('').trim());
        return;
      }
      if (text === '\u007f' || text === '\b') {
        chunks.pop();
        return;
      }
      chunks.push(text);
    };
    const cleanup = () => {
      stdin.off('data', onData);
      if (stdin.isTTY) {
        stdin.setRawMode(false);
      }
      stdin.pause();
    };
    stdin.setRawMode(true);
    stdin.resume();
    stdin.on('data', onData);
  });
}

export function confirmedYes(answer) {
  return String(answer || '').trim().toLowerCase() === 'yes';
}
