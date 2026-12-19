import { readCredentials, modelReady } from '../services/credentials.js';
import { describeModel } from './init.js';
import { testModel } from '../services/modelClient.js';
import { redactCli } from '../services/redact.js';

export async function modelCommand(action) {
  const credentials = await readCredentials();
  if (action === 'test') {
    if (!modelReady(credentials)) {
      throw new Error('No model login is configured. Run ch init.');
    }
    const reply = await testModel(credentials);
    console.log('Model connection succeeded.');
    console.log(redactCli(reply));
    return;
  }
  console.log(describeModel(credentials));
}
