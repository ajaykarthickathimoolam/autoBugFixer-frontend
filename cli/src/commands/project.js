import { inspectRepository } from '../services/gitService.js';
import { addProject, listProjects } from '../services/projectRegistry.js';

function createProjectName(repositoryPath) {
  const folderName = repositoryPath.split(/[\\/]/).filter(Boolean).pop();
  return folderName.replace(/[^a-zA-Z0-9_-]/g, '-');
}

export async function projectCommand(action, repositoryPath) {
  if (action === 'add') {
    if (!repositoryPath) {
      throw new Error('Usage: ch project add <repository-path>');
    }

    const repository = await inspectRepository(repositoryPath);
    const name = createProjectName(repository.path);
    const project = await addProject({
      name,
      path: repository.path,
      branch: repository.branch,
      baseBranch: repository.branch,
      remoteUrl: repository.remoteUrl,
      buildCommand: '',
      testCommand: '',
      addedAt: new Date().toISOString(),
    });

    console.log('\nProject registered successfully.');
    console.log(`Name : ${project.name}`);
    console.log(`Path : ${project.path}`);
    console.log(`Branch: ${project.branch}`);
    return;
  }

  if (action === 'list') {
    const projects = await listProjects();
    if (projects.length === 0) {
      console.log('No projects registered yet.');
      return;
    }

    console.log('\nRegistered CodeHealer Projects');
    console.log('------------------------------');
    for (const project of projects) {
      console.log(`\nName   : ${project.name}`);
      console.log(`Path   : ${project.path}`);
      console.log(`Branch : ${project.baseBranch || project.branch}`);
      console.log(`Remote : ${project.remoteUrl || '(none)'}`);
    }
    return;
  }

  console.log('Usage:');
  console.log('  ch project add <repository-path>');
  console.log('  ch project list');
  console.log('  ch projects');
}
