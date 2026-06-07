import { defineConfig } from './src/index.ts';

const config = defineConfig({
  type: 'lib',
  overrides: {
    pack: {
      entry: ['src/index.ts'],
      dts: {},
    },
  },
});
export default config;
