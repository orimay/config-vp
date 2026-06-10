import type { AllowWarnDeny, DummyRule, DummyRuleMap } from 'oxlint';

// Cosmetic / auto-fixable rules are emitted as warnings, not errors: oxfmt already fixes
// them, so as errors they're editor noise. As warnings, VSCode can hide them (see the
// matching eslint.rules.customizations in .vscode/settings.json) while `vp check` still
// enforces them (denyWarnings). This list mirrors that customization list one-for-one —
// globs and all; patterns matching no configured rule are harmless no-ops kept for parity.
const WARN_PATTERNS = [
  '@stylistic/*',
  '@typescript-eslint/consistent-type-imports',
  '@typescript-eslint/no-unused-vars',
  'import/*',
  'vue/padding-line-between-blocks',
  'vue/first-attribute-linebreak',
  'vue/quote-props',
  'vue/*html-*',
  'vue/*-line',
  'vue/*-order',
  'vue/*-spacing',
  'vue/attribute-hyphenation',
  'vue/object-property-newline',
  '@typescript-eslint/no-import-type-side-effects',
];

const toMatcher = (pattern: string): RegExp =>
  new RegExp(`^${pattern.replaceAll('.', String.raw`\.`).replaceAll('*', '.*')}$`);

// oxlint reports some rules without their eslint-style plugin prefix (e.g. `no-unused-vars`
// for `@typescript-eslint/no-unused-vars`), so non-glob patterns also match the bare name.
const warnMatchers = WARN_PATTERNS.flatMap(pattern => {
  const matchers = [toMatcher(pattern)];
  if (!pattern.includes('*')) {
    const bare = pattern.replace(/^@?[\w-]+\//, '');
    if (bare !== pattern) matchers.push(toMatcher(bare));
  }
  return matchers;
});

const isCosmetic = (name: string): boolean => warnMatchers.some(re => re.test(name));

/**
 * Return a copy of `rules` with cosmetic / auto-fixable rules downgraded from `error` to
 * `warn` (see WARN_PATTERNS). Wrap any rules map with this — `lint.rules`, `vueLint.rules`,
 * and each `vueLint` override's `rules`.
 */
export function warnCosmetic(rules: DummyRuleMap): DummyRuleMap {
  const result: Record<string, DummyRule> = {};
  for (const [name, value] of Object.entries(rules as Record<string, DummyRule>)) {
    if (isCosmetic(name) && value === 'error') {
      result[name] = 'warn';
    } else if (isCosmetic(name) && Array.isArray(value) && value[0] === 'error') {
      const warn: AllowWarnDeny = 'warn';
      result[name] = [warn, ...value.slice(1)];
    } else {
      result[name] = value;
    }
  }
  return result;
}
