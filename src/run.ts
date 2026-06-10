import type { UserConfig } from 'vite-plus';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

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
 * The filesystem path of a V8 stack frame, or undefined if the frame has none.
 * Handles both `at fn (LOC)` and `at LOC` forms, strips the trailing `:line:col`,
 * and resolves `file://` URLs (Windows ESM frames) to native paths. Ignores
 * non-file frames like `node:internal/...`.
 */
function stackFramePath(line: string): string | undefined {
  const paren = /\((.+)\)\s*$/.exec(line);
  let loc = (paren ? paren[1] : line.replace(/^\s*at\s+/, '')).trim();
  if (!loc) return undefined;
  loc = loc.replace(/:\d+:\d+$/, '').replace(/:\d+$/, '');
  if (loc.startsWith('file://')) {
    try {
      return fileURLToPath(loc);
    } catch {
      return undefined;
    }
  }
  // A bare path: POSIX `/…` or Windows `C:\…` / `C:/…`. Reject `node:…` etc.
  return /^([A-Za-z]:[/\\]|\/)/.test(loc) ? loc : undefined;
}

/**
 * Directory of the vite config that called us. process.cwd() is unreliable — vp
 * evaluates every package's config from the invocation cwd — so we recover the
 * caller's location from the stack instead. vp bundles each config to
 * `<pkg>/node_modules/.vite-temp/...`; the package dir is the part before that.
 * Cross-platform: matches against a `/`-normalized copy but returns a native path.
 */
function callerPackageDir(): string | undefined {
  const stack = new Error().stack ?? '';
  for (const line of stack.split('\n')) {
    const filePath = stackFramePath(line);
    if (!filePath) continue;
    const norm = filePath.replace(/\\/g, '/'); // backslashes align 1:1 with the original
    const tempIdx = norm.indexOf('/node_modules/.vite-temp/');
    if (tempIdx !== -1) return filePath.slice(0, tempIdx);
    if (/\/[^/]*\.config\.[^/]*$/.test(norm) && !norm.includes('/node_modules/')) {
      return dirname(filePath);
    }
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
