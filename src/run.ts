import type { UserConfig } from 'vite-plus';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

interface RunOptions {
  lib?: boolean;
  nuxt?: 'spa' | 'ssr';
  vueApp?: boolean;
}

function hasWorkspaceMarker(dir: string): boolean {
  if (existsSync(join(dir, 'pnpm-workspace.yaml')) || existsSync(join(dir, 'pnpm-workspace.yml')))
    return true;
  try {
    const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')) as {
      workspaces?: unknown;
    };
    return Array.isArray(pkg.workspaces);
  } catch {
    return false;
  }
}

/**
 * Directory of the vite config that called us. process.cwd() is unreliable — vp
 * evaluates every package's config from the invocation cwd — so we recover the
 * caller's location from the stack instead. vp bundles each config to
 * `<pkg>/node_modules/.vite-temp/...`; the package dir is the part before that.
 */
function callerPackageDir(): string | undefined {
  const stack = new Error().stack ?? '';
  for (const line of stack.split('\n')) {
    const temp = line.match(/(\/.+?)\/node_modules\/\.vite-temp\//);
    if (temp) return temp[1];
    const direct = line.match(/(\/.+?)\/[^/]*\.config\.[^/\s:)]+/);
    if (direct && !direct[1].includes('/node_modules/')) return direct[1];
  }
  return undefined;
}

/** Script names in the calling package's package.json — these override our generated tasks. */
function packageScriptNames(): Set<string> {
  const dir = callerPackageDir() ?? process.cwd();
  try {
    const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')) as {
      scripts?: Record<string, unknown>;
    };
    return new Set(Object.keys(pkg.scripts ?? {}));
  } catch {
    return new Set();
  }
}

/** True when the calling config's package is the workspace root (or a standalone project). */
function isProjectRoot(): boolean {
  const dir = callerPackageDir() ?? process.cwd();
  if (hasWorkspaceMarker(dir)) return true;
  let parent = dirname(dir);
  while (parent !== dirname(parent)) {
    if (hasWorkspaceMarker(parent)) return false;
    parent = dirname(parent);
  }
  return true;
}

export function buildRunConfig(options: RunOptions = {}): NonNullable<UserConfig['run']> {
  const tasks: Record<string, { command: string; cache?: boolean }> = {
    'check': { command: 'vp check --fix' },
    'test': { command: 'vp test --run --passWithNoTests' },
    'test:watch': { command: 'vp test --passWithNoTests', cache: false },
    'test:coverage': { command: 'vp test --coverage --passWithNoTests' },
  };

  switch (true) {
    case options.lib:
      tasks.build = { command: 'vp pack' };
      tasks.dev = { command: 'vp pack --watch', cache: false };
      tasks.release = {
        command:
          'vp check --fix && vp test --run --passWithNoTests && vp pack && vpx bumpp && pnpm publish',
        cache: false,
      };
      break;
    case options.nuxt === 'spa':
      tasks.build = { command: 'nuxt generate' };
      tasks.dev = { command: 'nuxt dev', cache: false };
      break;
    case options.nuxt === 'ssr':
      tasks.build = { command: 'nuxt build' };
      tasks.dev = { command: 'nuxt dev', cache: false };
      break;
    case options.vueApp:
      tasks.build = { command: 'vite build' };
      tasks.dev = { command: 'vite dev', cache: false };
      break;
  }

  if (isProjectRoot()) {
    tasks['setup:vscode'] = { command: 'vp-setup-vscode', cache: false };
  }

  // A package.json script of the same name wins — don't emit a conflicting task.
  const scripts = packageScriptNames();
  const tasksWithoutConflicts = Object.fromEntries(
    Object.entries(tasks).filter(([name]) => !scripts.has(name)),
  );

  return { tasks: tasksWithoutConflicts };
}
