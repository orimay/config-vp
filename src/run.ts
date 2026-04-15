import type { UserConfig } from 'vite-plus';

interface RunOptions {
  lib?: boolean;
  nuxt?: 'spa' | 'ssr';
  vueApp?: boolean;
  root?: boolean;
}

export function buildRunConfig(options: RunOptions = {}): NonNullable<UserConfig['run']> {
  const tasks: Record<string, { command: string; cache?: boolean }> = {
    'check': { command: 'vp check --fix' },
    'test': { command: 'vp test --run' },
    'test:watch': { command: 'vp test', cache: false },
    'test:coverage': { command: 'vp test --coverage' },
  };

  if (options.lib) {
    tasks.build = { command: 'vp pack' };
    tasks.dev = { command: 'vp pack --watch', cache: false };
    tasks.release = {
      command: 'vp check --fix && vp test --run && vp pack && vpx bumpp && pnpm publish',
      cache: false,
    };
  } else if (options.nuxt) {
    tasks.build = { command: options.nuxt === 'spa' ? 'nuxt generate' : 'nuxt build' };
    tasks.dev = { command: 'nuxt dev', cache: false };
  } else if (options.vueApp) {
    tasks.build = { command: 'vite build' };
    tasks.dev = { command: 'vite dev', cache: false };
  }

  if (options.root) {
    tasks.check = { command: 'vp run -r check', cache: false };
    tasks.build = { command: 'vp run -r build', cache: false };
    tasks['setup-vscode'] = { command: 'vp-setup-vscode', cache: false };
  }

  return { tasks };
}
