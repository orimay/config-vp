import type { OxlintConfig } from 'oxlint';
import { warnCosmetic } from './warn-cosmetic';

export const vueLint: OxlintConfig = {
  plugins: ['vue'],
  overrides: [
    {
      files: ['**/*.vue'],
      rules: warnCosmetic({
        '@stylistic/no-multiple-empty-lines': ['error', { max: 1, maxBOF: 1, maxEOF: 0 }],
      }),
    },
    {
      // tsgo can't resolve .vue component prop types — these are false positives in stories
      files: ['**/*.stories.ts', '**/*.stories.tsx'],
      rules: warnCosmetic({
        '@typescript-eslint/no-unsafe-assignment': 'off',
        '@typescript-eslint/no-unsafe-argument': 'off',
        '@typescript-eslint/no-unsafe-call': 'off',
        '@typescript-eslint/no-unsafe-member-access': 'off',
        '@typescript-eslint/no-unsafe-return': 'off',
      }),
    },
  ],
  rules: warnCosmetic({
    'vue/define-emits-declaration': ['error', 'type-based'],
    'vue/define-props-declaration': ['error', 'type-based'],
    'vue/define-props-destructuring': 'allow',
    'vue/no-export-in-script-setup': 'error',
    'vue/no-import-compiler-macros': 'error',
    'vue/no-lifecycle-after-await': 'error',
    'vue/no-multiple-slot-args': 'error',
    'vue/no-required-prop-with-default': 'error',
    'vue/no-this-in-before-route-enter': 'error',
    'vue/prefer-import-from-vue': 'error',
    'vue/require-default-export': 'error',
    'vue/require-typed-ref': 'error',
    'vue/valid-define-emits': 'error',
    'vue/valid-define-props': 'error',
  }),
} satisfies OxlintConfig;
