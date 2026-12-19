import path from 'node:path';
import { inspectRepository } from './gitService.js';
import { findProjectByPath, getActiveProject, listProjects } from './projectRegistry.js';

export async function resolveProject(explicitPath) {
  if (explicitPath) {
    const repository = await inspectRepository(explicitPath);
    const project = await findProjectByPath(repository.path);
    if (!project) {
      throw new Error('That repository is not registered. Run ch open first.');
    }
    return project;
  }

  try {
    const repository = await inspectRepository(process.cwd());
    const current = await findProjectByPath(repository.path);
    if (current) {
      return current;
    }
    const projects = await listProjects();
    const nested = projects.find((project) => {
      const relative = path.relative(project.path, repository.path);
      return relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative));
    });
    if (nested) {
      return nested;
    }
  } catch {
    // Fall through to the active project when the current folder is not a repo.
  }

  const active = await getActiveProject();
  if (!active) {
    throw new Error('No local project is open. From the repo folder, run ch open --test "<command>".');
  }
  return active;
}
