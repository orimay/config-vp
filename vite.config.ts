import { defineConfig } from './src/index.ts';

const config = defineConfig({
  type: 'lib',
  config: c => {
    c.pack = { ...c.pack, entry: ['src/index.ts'], dts: {} };
    // jj-aware release: bump on a fresh empty commit, advance `main` to it, then publish.
    c.run.tasks.release.command = [
      'vp check --fix',
      'vp test --run --passWithNoTests',
      'vp pack',
      '{ [ "$(jj log -r @ --no-graph --color never -T empty)" = "true" ] || jj new; }',
      'vpx bumpp',
      'jj bookmark move main --to @',
      'pnpm publish --no-git-checks',
    ].join(' && ');
  },
});
export default config;
