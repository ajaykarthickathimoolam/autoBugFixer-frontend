import { inspectRepository } from '../services/gitService.js';
import {
  findProjectByPath,
  listProjects,
  setActiveProject,
  upsertProject,
} from '../services/projectRegistry.js';
import { parseArgs, flag } from '../services/args.js';
import { ask } from '../services/prompt.js';

function projectName(repositoryPath) {
  return repositoryPath.split(/[\\/]/).filter(Boolean).pop().replace(/[^a-zA-Z0-9_-]/g, '-');
}

export async function openCommand(argv) {
  const { flags, positional } = parseArgs(argv);
  let targetPath = positional[0];

  if (targetPath) {
    const projects = await listProjects();
    const registered = projects.find((project) => project.name === targetPath);
    if (registered) {
      targetPath = registered.path;
    }
  }

  const repository = await inspectRepository(targetPath || process.cwd());
  const existing = await findProjectByPath(repository.path);
  const baseBranch = flag(flags, 'base') || existing?.baseBranch || repository.branch;
  let buildCommand = flag(flags, 'build') || existing?.buildCommand || '';
  let testCommand = flag(flags, 'test') || existing?.testCommand || '';

  if (!flag(flags, 'test') && !testCommand && process.stdin.isTTY) {
    testCommand = await ask('Test command for this folder (optional, press Enter to skip): ');
  }

  const project = await upsertProject({
    name: existing?.name || projectName(repository.path),
    path: repository.path,
    branch: repository.branch,
    baseBranch,
    remoteUrl: repository.remoteUrl,
    buildCommand,
    testCommand,
    addedAt: existing?.addedAt || new Date().toISOString(),
  });
  await setActiveProject(project.name);

  console.log('\nCodeHealer - Local Repository');
  console.log('-----------------------------');
  if (!positional[0]) {
    console.log('Folder     : current directory');
  }
  console.log(`Repository : ${repository.path}`);
  console.log(`Branch     : ${repository.branch}`);
  console.log(`Base       : ${project.baseBranch}`);
  console.log(`Remote     : ${repository.remoteUrl || '(none)'}`);
  if (project.buildCommand) console.log(`Build      : ${project.buildCommand}`);
  if (project.testCommand) console.log(`Test       : ${project.testCommand}`);

  console.log('\nGit Status');
  console.log('----------');
  console.log(repository.status || 'Working tree clean');
  if (repository.dirty) {
    console.log('\nUncommitted changes are present. Fixes run in a separate worktree and will not edit this checkout.');
  }

  console.log('\nRepository registered.');
}
