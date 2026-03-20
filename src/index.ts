import type { OxlintConfig } from 'oxlint';
import type { UserConfig } from 'vite-plus';
import { fmt } from './fmt';
import { lint } from './lint';
import { pack } from './pack';
import { buildRunConfig } from './run';
import { staged } from './staged';
import { vueLint } from './vue-lint';

export { fmt } from './fmt';
export { ignorePatterns } from './ignore';
export { lint } from './lint';
export { pack } from './pack';
export { buildRunConfig } from './run';
export { staged } from './staged';
export { vueLint } from './vue-lint';

export type ProjectType = 'lib' | 'lib:nuxt' | 'lib:vue' | 'nuxt:spa' | 'nuxt:ssr' | 'vue';

export interface ConfigOptions {
  /** Project type — drives vue lint, pack inclusion, and dev/build/release tasks. */
  type?: ProjectType;
  /** Deep-merged on top of everything else for project-specific customizations. */
  overrides?: Partial<UserConfig>;
}

const DEEP_MERGE_KEYS = new Set(['fmt', 'pack', 'staged']);

function mergeLayers(base: UserConfig, ...layers: Partial<UserConfig>[]): UserConfig {
  const result = { ...base };

  for (const layer of layers) {
    // Special merge for lint (extends chain)
    if (layer.lint) {
      result.lint = { extends: [result.lint as OxlintConfig], ...layer.lint };
    }
    // Special merge for run (deep-merge tasks)
    if (layer.run) {
      result.run = {
        ...result.run,
        ...layer.run,
        tasks: { ...result.run?.tasks, ...layer.run.tasks },
      };
    }
    // Pass through all other keys — deep-merge known config-vp keys, override the rest
    for (const [key, value] of Object.entries(layer)) {
      if (key === 'lint' || key === 'run') continue;
      if (DEEP_MERGE_KEYS.has(key)) {
        (result as Record<string, unknown>)[key] = {
          ...(((result as Record<string, unknown>)[key] as Record<string, unknown> | undefined) ??
            {}),
          ...(value as Record<string, unknown>),
        };
      } else {
        (result as Record<string, unknown>)[key] = value;
      }
    }
  }

  return result;
}

export function mergeLintConfigs(...configs: OxlintConfig[]): OxlintConfig {
  if (configs.length === 0) return {};
  if (configs.length === 1) return configs[0];
  return configs.reduce((acc, config) => {
    const merged = { ...acc };
    for (const [key, value] of Object.entries(config)) {
      const existing = (merged as Record<string, unknown>)[key];
      if (Array.isArray(existing) && Array.isArray(value)) {
        (merged as Record<string, unknown>)[key] = [...existing, ...value];
      } else if (
        existing &&
        typeof existing === 'object' &&
        !Array.isArray(existing) &&
        value &&
        typeof value === 'object' &&
        !Array.isArray(value)
      ) {
        (merged as Record<string, unknown>)[key] = { ...existing, ...value };
      } else {
        (merged as Record<string, unknown>)[key] = value;
      }
    }
    return merged;
  });
}

export function defineConfig(options: ConfigOptions = {}): UserConfig {
  const t = options.type;
  const isVue =
    t === 'lib:vue' || t === 'lib:nuxt' || t === 'vue' || t === 'nuxt:spa' || t === 'nuxt:ssr';
  const isPack = t === 'lib' || t === 'lib:vue' || t === 'lib:nuxt' || !!options.overrides?.pack;

  // Merge lint first so we can pass it to buildRunConfig for vp-check
  const mergedLint = isVue
    ? options.overrides?.lint
      ? mergeLintConfigs(lint, vueLint, options.overrides.lint as OxlintConfig)
      : mergeLintConfigs(lint, vueLint)
    : options.overrides?.lint
      ? mergeLintConfigs(lint, options.overrides.lint as OxlintConfig)
      : lint;

  const hasLintOverrides = !!options.overrides?.lint;
  const run = buildRunConfig({
    vue: isVue,
    pack: isPack,
    nuxt: t === 'nuxt:spa' ? 'spa' : t === 'nuxt:ssr' ? 'ssr' : undefined,
    vueApp: t === 'vue',
    lintJson: hasLintOverrides ? JSON.stringify(mergedLint) : undefined,
  });

  const base: UserConfig = { lint: mergedLint, fmt, staged, run, ...(isPack ? { pack } : {}) };

  // Apply non-lint overrides
  const layers: Partial<UserConfig>[] = [];
  if (options.overrides) {
    const { lint: _lintOverride, ...rest } = options.overrides;
    if (Object.keys(rest).length > 0) layers.push(rest);
  }

  return layers.length > 0 ? mergeLayers(base, ...layers) : base;
}
