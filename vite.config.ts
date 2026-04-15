import { defineConfig } from 'vite-plus';
import { defineConfig as defineVpConfig } from './dist/index.mjs';

export default defineConfig(
  defineVpConfig({
    type: 'lib',
    overrides: {
      pack: {
        entry: ['src/index.ts'],
        dts: {},
      },
    } as Record<string, unknown>,
  }) as never,
);
