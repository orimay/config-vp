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

export type DeepPartial<T> = T extends (...args: never[]) => unknown
  ? T
  : T extends (infer U)[]
    ? DeepPartial<U>[]
    : T extends object
      ? { [K in keyof T]?: DeepPartial<T[K]> }
      : T;

type PackOverride = DeepPartial<NonNullable<UserConfig['pack']>> | false;

type ConfigBag = Omit<DeepPartial<UserConfig>, 'pack'> & {
  ignorePatterns?: string[];
  pack?: PackOverride;
};

export interface ConfigOptions {
  /** Project type — drives vue lint, pack inclusion, and dev/build/release tasks. */
  type?: ProjectType;
  /** Workspace root marker — adds recursive check/build fan-out + setup-vscode task. */
  root?: boolean;
  /** Replace semantics: values replace defaults, objects shallow-merge at known keys. Exception: lint is always additive (deep-merged). Pass `pack: false` to suppress pack inclusion. */
  overrides?: ConfigBag;
  /** Additive semantics: arrays concatenate, objects deep-merge. Applied AFTER overrides. Pass `pack: false` to suppress pack inclusion. */
  extends?: ConfigBag;
}

const DEEP_MERGE_KEYS = new Set(['fmt', 'pack', 'staged']);

function deepExtend(target: unknown, source: unknown): unknown {
  if (source === undefined) return target;
  if (Array.isArray(target) && Array.isArray(source)) {
    return [...(target as unknown[]), ...(source as unknown[])];
  }
  if (
    target !== null &&
    typeof target === 'object' &&
    !Array.isArray(target) &&
    source !== null &&
    typeof source === 'object' &&
    !Array.isArray(source)
  ) {
    const result: Record<string, unknown> = { ...(target as Record<string, unknown>) };
    for (const [key, value] of Object.entries(source as Record<string, unknown>)) {
      result[key] = key in result ? deepExtend(result[key], value) : value;
    }
    return result;
  }
  return source;
}

function mergeLayers(base: UserConfig, ...layers: Partial<UserConfig>[]): UserConfig {
  const result = { ...base };

  for (const layer of layers) {
    if (layer.lint) {
      const { extends: layerExtends, ...layerLintRest } = layer.lint as OxlintConfig;
      const baseArr = result.lint ? [result.lint] : [];
      const combined = layerExtends !== undefined
        ? [...baseArr, ...(Array.isArray(layerExtends) ? layerExtends : [layerExtends])]
        : baseArr;
      result.lint = combined.length > 0
        ? { extends: combined, ...layerLintRest }
        : { ...layerLintRest };
    }
    if (layer.run) {
      result.run = {
        ...result.run,
        ...layer.run,
        tasks: { ...result.run?.tasks, ...layer.run.tasks },
      };
    }
    for (const [key, value] of Object.entries(layer)) {
      if (key === 'lint' || key === 'run') continue;
      if (DEEP_MERGE_KEYS.has(key)) {
        (result as Record<string, unknown>)[key] = {
          ...((result as Record<string, unknown>)[key] as Record<string, unknown> | undefined),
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

export function defineConfig(options: ConfigOptions = {}): UserConfig {
  const t = options.type;
  const isVue =
    t === 'lib:vue' || t === 'lib:nuxt' || t === 'vue' || t === 'nuxt:spa' || t === 'nuxt:ssr';
  const isLib = t === 'lib' || t === 'lib:vue' || t === 'lib:nuxt';
  const overridesPack = options.overrides?.pack;
  const extendsPack = options.extends?.pack;
  const isPack = (isLib || !!overridesPack || !!extendsPack) &&
    overridesPack !== false &&
    extendsPack !== false;

  // Lint chain: base → vueLint? → overrides.lint? → extends.lint?
  const lintLayers: OxlintConfig[] = [lint];
  if (isVue) lintLayers.push(vueLint);
  if (options.overrides?.lint) lintLayers.push(options.overrides.lint as OxlintConfig);
  if (options.extends?.lint) lintLayers.push(options.extends.lint as OxlintConfig);
  let mergedLint = mergeLintConfigs(...lintLayers);

  // ignorePatterns shortcut applies to both lint and fmt
  if (options.overrides?.ignorePatterns) {
    mergedLint = { ...mergedLint, ignorePatterns: options.overrides.ignorePatterns };
  }
  if (options.extends?.ignorePatterns) {
    mergedLint = {
      ...mergedLint,
      ignorePatterns: [...(mergedLint.ignorePatterns ?? []), ...options.extends.ignorePatterns],
    };
  }

  // Fmt: overrides.ignorePatterns replaces, extends.ignorePatterns concatenates
  let mergedFmt = fmt as UserConfig['fmt'] & { ignorePatterns?: string[] };
  if (options.overrides?.ignorePatterns) {
    mergedFmt = { ...mergedFmt, ignorePatterns: options.overrides.ignorePatterns };
  }
  if (options.extends?.ignorePatterns) {
    mergedFmt = {
      ...mergedFmt,
      ignorePatterns: [...(mergedFmt?.ignorePatterns ?? []), ...options.extends.ignorePatterns],
    };
  }

  const run = buildRunConfig({
    lib: isLib,
    nuxt: t === 'nuxt:spa' ? 'spa' : t === 'nuxt:ssr' ? 'ssr' : undefined,
    vueApp: t === 'vue',
    root: options.root,
  });

  const base: UserConfig = {
    lint: mergedLint,
    fmt: mergedFmt,
    staged,
    run,
    ...(isPack && { pack }),
  };

  // 1. Apply non-lint overrides (replace semantics)
  let result = base;
  if (options.overrides) {
    const { lint: _l, ignorePatterns: _ip, pack: _p, ...rest } = options.overrides;
    const layer = overridesPack !== undefined && overridesPack !== false
      ? { ...rest, pack: overridesPack } as Partial<UserConfig>
      : rest as Partial<UserConfig>;
    if (Object.keys(layer).length > 0) result = mergeLayers(result, layer);
  }

  // 2. Apply non-lint extends on top (additive semantics)
  if (options.extends) {
    const { lint: _l, ignorePatterns: _ip, pack: _p, ...rest } = options.extends;
    const layer = extendsPack !== undefined && extendsPack !== false
      ? { ...rest, pack: extendsPack }
      : rest;
    if (Object.keys(layer).length > 0) result = deepExtend(result, layer) as UserConfig;
  }

  return result;
}
