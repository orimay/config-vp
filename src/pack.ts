import type { UserConfig } from 'vite-plus';

export const pack = {
  dts: true,
  format: ['esm'],
  sourcemap: false,
} satisfies UserConfig['pack'];
