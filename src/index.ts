import type { OxlintConfig } from 'oxlint';
import type { UserConfig } from 'vite-plus';
import { fmt } from './fmt';
import { lint } from './lint';
import { pack } from './pack';
import { buildRunConfig } from './run';
import { staged } from './staged';
import { vueLint } from './vue-lint';

export type ProjectType = 'lib' | 'lib:nuxt' | 'lib:vue' | 'nuxt:spa' | 'nuxt:ssr' | 'vue';

type Run = NonNullable<UserConfig['run']>;
/** A single task as the object form (config-vp always emits objects, never string shorthands). */
type Task = Exclude<NonNullable<Run['tasks']>[string], string | string[]>;
/** The pack config object form (never the multi-output array). */
type Pack = Exclude<NonNullable<UserConfig['pack']>, readonly unknown[]>;

/**
 * The config as config-vp actually builds it: `lint`/`fmt`/`staged`/`run` are always present,
 * `run.tasks` is a map of task objects, and `pack` (when present) is the object form. This lets
 * the `config` hook mutate `c.run.tasks.x.command`, spread `c.pack`, etc. without guards.
 */
export type ResolvedConfig = Omit<UserConfig, 'fmt' | 'lint' | 'pack' | 'run' | 'staged'> & {
  lint: OxlintConfig;
  fmt: NonNullable<UserConfig['fmt']>;
  staged: NonNullable<UserConfig['staged']>;
  run: Omit<Run, 'tasks'> & { tasks: Record<string, Task> };
  pack?: Pack;
};

export interface ConfigOptions {
  /** Project type — drives Vue lint rules, library packaging, and dev/build/release tasks. */
  type?: ProjectType;
  /**
   * Ignore globs for both lint and fmt. An array sets the list; a function receives the built-in
   * defaults and returns the final list (e.g. `(defaults) => [...defaults, 'generated/**']`).
   */
  ignorePatterns?: ((defaults: string[]) => string[]) | string[];
  /**
   * Final customization hook. Receives the fully built config and may mutate it in place and/or
   * return a new one (a returned value wins; otherwise the mutated argument is used).
   */
  config?: (config: ResolvedConfig) => ResolvedConfig | undefined;
}

/** Merge OxlintConfig objects: arrays concat, nested objects shallow-merge, scalars replace. */
function mergeLintConfigs(...configs: OxlintConfig[]): OxlintConfig {
  if (configs.length === 1) return { ...configs[0] };
  return configs.reduce((acc, config) => {
    const merged = { ...acc };
    for (const [key, value] of Object.entries(config)) {
      const existing = (merged as Record<string, unknown>)[key];
      if (Array.isArray(existing) && Array.isArray(value)) {
        (merged as Record<string, unknown>)[key] = [
          ...(existing as unknown[]),
          ...(value as unknown[]),
        ];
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

export function defineVitePlusConfig(options: ConfigOptions = {}): UserConfig {
  const t = options.type;
  const isVue =
    t === 'lib:vue' || t === 'lib:nuxt' || t === 'vue' || t === 'nuxt:spa' || t === 'nuxt:ssr';
  const isLib = t === 'lib' || t === 'lib:vue' || t === 'lib:nuxt';

  const mergedLint = isVue ? mergeLintConfigs(lint, vueLint) : mergeLintConfigs(lint);

  // ignorePatterns: array sets the list, function derives it from the defaults; both lint and fmt.
  const defaultIgnore = mergedLint.ignorePatterns ?? [];
  const ignorePatterns =
    typeof options.ignorePatterns === 'function'
      ? options.ignorePatterns(defaultIgnore)
      : (options.ignorePatterns ?? defaultIgnore);

  const run = buildRunConfig({
    lib: isLib,
    nuxt: t === 'nuxt:spa' ? 'spa' : t === 'nuxt:ssr' ? 'ssr' : undefined,
    vueApp: t === 'vue',
  });

  const base = {
    lint: { ...mergedLint, ignorePatterns },
    fmt: { ...fmt, ignorePatterns },
    staged,
    run,
    ...(isLib && { pack }),
  } as ResolvedConfig;

  return options.config ? (options.config(base) ?? base) : base;
}
