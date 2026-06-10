import { defineVitePlusConfig } from './src/index.ts';

const config = defineVitePlusConfig({
  type: 'lib',
  config: c => {
    c.pack = { ...c.pack, entry: ['src/index.ts'], dts: {} };
    // jj-aware release: bump on a fresh empty commit, advance `main` to it, then publish.
    c.run.tasks.release.command = [
      'vp check --fix',
      'vp test --run --passWithNoTests',
      'vp pack',
      '{ [ "$(jj log -r @ --no-graph --color never -T empty)" = "true" ] || jj new; }',
      '{ vpx bumpp || true; }', // bumpp's git step fails under jj; the version bump itself still lands. Grouped so only bumpp's failure is ignored, not the earlier && steps.
      'jj bookmark move main --to @-',
      'npm login',
      'pnpm publish --no-git-checks',
    ].join(' && ');
  },
});
export default config;
