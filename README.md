# orimay-config-vp

Shared [vite-plus](https://viteplus.dev) configuration — opinionated defaults for linting,
formatting, task running, and staged checks. Optional Vue and pack layers with deep-merge overrides.

## Install

```sh
pnpm add -D orimay-config-vp vite-plus oxlint oxfmt
```

## Usage

```ts
// vite.config.ts
import { defineConfig as defineVpConfig } from 'orimay-config-vp';
import { defineConfig } from 'vite-plus';

export default defineConfig(
  defineVpConfig({
    vue: true, // Enable Vue lint rules (optional)
    pack: true, // Include pack/tsdown config (optional)
    overrides: {}, // Deep-merged on top (optional)
  }),
);
```

### Root package (no Vue, no pack)

```ts
export default defineConfig(defineVpConfig());
```

### Library package

```ts
export default defineConfig(
  defineVpConfig({
    pack: true,
    overrides: {
      pack: { entry: ['src/index.ts'], format: ['esm', 'cjs'] },
      test: {},
    },
  }),
);
```

### Vue library

```ts
export default defineConfig(
  defineVpConfig({
    vue: true,
    pack: true,
    overrides: {
      pack: { entry: ['src/index.ts'] },
      test: {},
    },
  }),
);
```

### Nuxt app (in `nuxt.config.vite.ts`)

```ts
import { defineConfig as defineVpConfig } from 'orimay-config-vp';

const vpConfig = defineVpConfig({ vue: true });
export const vite = { ...vpConfig /* app-specific overrides */ };
```

## Options

| Option      | Type                  | Default | Description                                    |
| ----------- | --------------------- | ------- | ---------------------------------------------- |
| `vue`       | `boolean`             | `false` | Vue lint plugin and SFC/template rules         |
| `pack`      | `boolean`             | `false` | tsdown config for library builds               |
| `overrides` | `Partial<UserConfig>` | —       | Deep-merged last for project-specific settings |

### Merge strategy

- `lint` — wrapped in `extends` (preserves base rules)
- `fmt`, `staged`, `pack` — shallow-merged
- `run` — merged with `tasks` combined

## Built-in tasks

| Task           | Command                                   | Purpose                                          |
| -------------- | ----------------------------------------- | ------------------------------------------------ |
| `check`        | `vp run check:one -r`                     | Recursive check across all workspace packages    |
| `check:one`    | `vp-check [--vue]`                        | Per-package lint and format                      |
| `pack`         | `vp run pack:one -r`                      | Recursive pack across all workspace packages     |
| `pack:one`     | `vp pack` (silent skip if no pack config) | Per-package build                                |
| `sync-fmt`     | generates `.oxfmtrc.json`                 | Sync IDE formatting config from package exports  |
| `setup-vscode` | `vp-setup-vscode`                         | Configure VSCode with oxc and install extensions |

### How `check:one` works

1. Generates `.oxlintrc.json` and `.oxfmtrc.json` from config-vp exports (merges Vue rules when
   `vue: true`)
2. Bridges `vite.config.ts` for Nuxt-only projects that lack one
3. For Vue packages without Nuxt: runs `vue-tsc` to generate `.vue.d.ts` declarations
4. Detects tsconfig: `.nuxt/tsconfig.app.json` for Nuxt, `.vue-types/tsconfig.lint.json` for
   non-Nuxt Vue
5. Runs `vp lint --fix` + `vp fmt` with the generated configs
6. Cleans up all temp files

### How `setup-vscode` works

1. Merges oxc settings into `.vscode/settings.json` (preserves existing comments and formatting)
   - `editor.defaultFormatter`: `oxc.oxc-vscode`
   - `editor.formatOnSave`, `editor.formatOnSaveMode`, `editor.codeActionsOnSave`
   - `oxc.enable`, `oxc.typeAware`
2. Adds `VoidZero.vite-plus-extension-pack` to `.vscode/extensions.json` recommendations
3. Installs the extension via `code` CLI (if available)

## Exports

| Export               | Description                                                                |
| -------------------- | -------------------------------------------------------------------------- |
| `defineConfig()`     | Main config builder                                                        |
| `mergeLintConfigs()` | Merge multiple `OxlintConfig` objects                                      |
| `buildRunConfig()`   | Task runner config builder (used internally)                               |
| `lint`               | Base oxlint config (TS, unicorn, import, jsdoc, promise)                   |
| `vueLint`            | Vue-specific lint rules (opt-in via `vue: true`)                           |
| `fmt`                | Oxfmt config (single quotes, semis, trailing commas, Tailwind/import sort) |
| `staged`             | Pre-commit staged checks (`vp check --fix` on JS/TS/Vue)                   |
| `pack`               | tsdown/pack config (opt-in via `pack: true`)                               |
| `ignorePatterns`     | Shared ignore globs (node_modules, dist, .nuxt, etc.)                      |

## tsconfig

Extends the shared base tsconfig:

```json
{ "extends": "orimay-config-vp/tsconfig" }
```

## CLI binaries

Installed to `node_modules/.bin/` when added as a dependency:

| Binary            | Description                                          |
| ----------------- | ---------------------------------------------------- |
| `vp-check`        | Per-package lint + format (used by `check:one` task) |
| `vp-setup-vscode` | Configure VSCode settings and install extensions     |

## Peer dependencies

- `vite-plus`
- `oxlint`
- `@stylistic/eslint-plugin`
- `eslint-plugin-perfectionist`

## License

MIT
