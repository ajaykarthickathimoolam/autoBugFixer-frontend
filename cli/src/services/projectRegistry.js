import fs from 'node:fs/promises';
import path from 'node:path';
import { configDir } from './home.js';

function registryFile() {
  return path.join(configDir(), 'projects.json');
}

function configFile() {
  return path.join(configDir(), 'config.json');
}

async function ensureConfigDir() {
  await fs.mkdir(configDir(), { recursive: true, mode: 0o700 });
}

async function readJson(file, fallback) {
  try {
    const content = await fs.readFile(file, 'utf8');
    return JSON.parse(content);
  } catch (error) {
    if (error.code === 'ENOENT') {
      return fallback;
    }
    throw error;
  }
}

async function writeJson(file, value, mode) {
  await ensureConfigDir();
  await fs.writeFile(file, `${JSON.stringify(value, null, 2)}\n`, { encoding: 'utf8', mode });
  await fs.chmod(file, mode);
}

async function readProjects() {
  const projects = await readJson(registryFile(), []);
  if (!Array.isArray(projects)) {
    throw new Error('Project registry must contain an array.');
  }
  return projects;
}

export async function readConfig() {
  const config = await readJson(configFile(), {});
  if (!config || typeof config !== 'object' || Array.isArray(config)) {
    throw new Error('CodeHealer config must be an object.');
  }
  return config;
}

export async function writeConfig(config) {
  await writeJson(configFile(), config, 0o600);
  return config;
}

export async function addProject(project) {
  const projects = await readProjects();
  const existing = projects.find(
    (item) => item.name === project.name || item.path === project.path
  );

  if (existing) {
    throw new Error(`Project already registered as "${existing.name}".`);
  }

  await writeJson(registryFile(), [...projects, project], 0o600);
  return project;
}

export async function upsertProject(project) {
  const projects = await readProjects();
  const index = projects.findIndex(
    (item) => item.name === project.name || item.path === project.path
  );
  const next = index === -1
    ? [...projects, project]
    : projects.map((item, itemIndex) => (itemIndex === index ? { ...item, ...project, name: item.name } : item));
  await writeJson(registryFile(), next, 0o600);
  return next[index === -1 ? next.length - 1 : index];
}

export async function listProjects() {
  return readProjects();
}

export async function findProjectByPath(repositoryPath) {
  const projects = await readProjects();
  return projects.find((project) => project.path === repositoryPath) || null;
}

export async function setActiveProject(name) {
  const config = await readConfig();
  config.activeProject = name;
  await writeConfig(config);
}

export async function getActiveProject() {
  const config = await readConfig();
  if (!config.activeProject) {
    return null;
  }
  const projects = await readProjects();
  return projects.find((project) => project.name === config.activeProject) || null;
}
