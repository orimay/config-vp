import type { OxfmtConfig } from 'oxfmt';
import { ignorePatterns } from './ignore';

export const fmt = {
  ignorePatterns,
  tabWidth: 2,
  useTabs: false,
  singleQuote: true,
  semi: true,
  proseWrap: 'always',
  arrowParens: 'avoid',
  bracketSameLine: false,
  bracketSpacing: true,
  vueIndentScriptAndStyle: true,
  printWidth: 100,
  endOfLine: 'lf',
  trailingComma: 'all',
  singleAttributePerLine: true,
  experimentalTailwindcss: {
    attributes: [
      'class',
      'appear-from-class',
      'appear-active-class',
      'appear-to-class',
      'enter-from-class',
      'enter-active-class',
      'enter-to-class',
      'leave-from-class',
      'leave-active-class',
      'leave-to-class',
    ],
  },
  experimentalSortImports: {
    groups: [
      'type-import',
      ['value-builtin', 'value-external'],
      'type-internal',
      'value-internal',
      ['type-parent', 'type-sibling', 'type-index'],
      ['value-parent', 'value-sibling', 'value-index'],
      'unknown',
    ],
    ignoreCase: false,
    newlinesBetween: false,
  },
  embeddedLanguageFormatting: 'auto',
  insertFinalNewline: true,
  objectWrap: 'preserve',
  quoteProps: 'consistent',
  sortPackageJson: true,
  overrides: [
    {
      files: ['*.md'],
      options: {
        proseWrap: 'never',
      },
    },
  ],
} satisfies OxfmtConfig;
