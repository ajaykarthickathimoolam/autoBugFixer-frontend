#!/usr/bin/env node

import { openCommand } from '../src/commands/open.js';
import { projectCommand } from '../src/commands/project.js';
import { initCommand, logoutCommand } from '../src/commands/init.js';
import { modelCommand } from '../src/commands/model.js';
import { ticketsCommand } from '../src/commands/tickets.js';
import { fixCommand } from '../src/commands/fix.js';
import {
  diffCommand,
  prCommand,
  rollbackCommand,
  statusCommand,
  testCommand,
} from '../src/commands/review.js';
import { redactCli } from '../src/services/redact.js';

const argv = process.argv.slice(2);
const [command, argument, extraArgument] = argv;

function usage() {
  console.log(`
CodeHealer CLI

Usage:
  ch --version
  ch init
  ch model
  ch model test
  ch open
  ch open --test "npx tsc --noEmit"
  ch open [repository-path] --test "npx tsc --noEmit"
  ch projects
  ch project add <repository-path>
  ch project list
  ch tickets [ticket-id]
  ch fix <ticket-id>
  ch status
  ch diff
  ch test
  ch pr
  ch rollback
  ch logout
`);
}

try {
  switch (command) {
    case 'init':
      await initCommand(argv.slice(1));
      break;
    case 'model':
      await modelCommand(argument);
      break;
    case 'open':
      await openCommand(argv.slice(1));
      break;
    case 'projects':
      await projectCommand('list');
      break;
    case 'project':
      await projectCommand(argument, extraArgument);
      break;
    case 'tickets':
      await ticketsCommand(argument);
      break;
    case 'fix':
      await fixCommand(argument);
      break;
    case 'status':
      await statusCommand();
      break;
    case 'diff':
      await diffCommand();
      break;
    case 'test':
      await testCommand();
      break;
    case 'pr':
      await prCommand();
      break;
    case 'rollback':
      await rollbackCommand();
      break;
    case 'logout':
      await logoutCommand();
      break;
    case '--version':
    case '-v':
      console.log('CodeHealer CLI v0.1.0');
      break;
    default:
      usage();
  }
} catch (error) {
  console.error(`\nCodeHealer: ${redactCli(error.message)}`);
  process.exitCode = 1;
}
