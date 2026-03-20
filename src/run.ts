import type { UserConfig } from 'vite-plus';
import { existsSync } from 'node:fs';

const SYNC_FMT =
  "node -e \"Promise.all([import('orimay-config-vp'),import('node:fs')]).then(([{fmt},{writeFileSync:w}])=>{w('.oxfmtrc.json',JSON.stringify(fmt,null,2)+'\\n')})\"";

interface RunOptions {
  vue?: boolean;
  pack?: boolean;
  nuxt?: 'spa' | 'ssr';
  vueApp?: boolean;
  /** Pre-merged lint config (JSON). When provided, vp-check uses it instead of merging from scratch. */
  lintJson?: string;
}

export function buildRunConfig(options: RunOptions = {}): NonNullable<UserConfig['run']> {
  const isRoot = existsSync('.vscode');
  const lintEnv = options.lintJson
    ? `VP_LINT=${Buffer.from(options.lintJson).toString('base64')} `
    : '';
  const checkCmd = `${lintEnv}${options.vue ? 'vp-check --vue' : 'vp-check'}`;

  const tasks: Record<string, { command: string; cache?: boolean }> = {
    'check:one': { command: checkCmd },
    'build:one': { command: 'vp pack 2>/dev/null || true' },
    'test': { command: 'vp test --run' },
    'test:watch': { command: 'vp test', cache: false },
    'test:coverage': { command: 'vp test --coverage' },
  };

  tasks['check'] = { command: 'vp run check:one -r', cache: false };
  tasks['build'] = { command: 'vp run build:one -r', cache: false };

  if (isRoot) {
    tasks['sync-fmt'] = { command: SYNC_FMT };
    tasks['setup-vscode'] = { command: 'vp-setup-vscode', cache: false };
    tasks['bridge'] = { command: 'vp-bridge', cache: false };
  }

  if (options.pack) {
    tasks['dev'] = { command: 'vp pack --watch', cache: false };
    tasks['release'] = {
      command: 'vp run check:one && vp test --run && vp pack && vpx bumpp && pnpm publish',
      cache: false,
    };
  }

  if (options.vueApp) {
    tasks['dev'] = { command: 'vite dev', cache: false };
    tasks['build:one'] = { command: 'vite build' };
  }

  if (options.nuxt) {
    tasks['dev'] = { command: 'nuxt dev', cache: false };
    tasks['build:one'] = { command: options.nuxt === 'spa' ? 'nuxt generate' : 'nuxt build' };
  }

  return { tasks };
}
