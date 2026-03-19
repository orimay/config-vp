import type { UserConfig } from 'vite-plus';

export const staged = {
  '*.{js,ts,tsx,vue}': 'vp check --fix',
} satisfies UserConfig['staged'];
