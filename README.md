# orimay-config-vp

Shared [vite-plus](https://viteplus.dev) configuration — opinionated defaults for linting,
formatting, task running, and staged checks. Project-type-driven Vue and pack layers with both
replace-semantics (`overrides`) and additive (`extends`) customization.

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
    type: 'lib', // Project type — drives vue lint, pack, and tasks
    overrides: {}, // Replace-semantics customizations (optional)
    extends: {}, // Additive customizations — arrays concat (optional)
  }),
);
```

### Workspace root (recursive fan-out + setup-vscode)

```ts
export default defineConfig(defineVpConfig({ root: true }));
```

Set `root: true` to mark a package as the workspace root. This swaps `check`/`build` for recursive
fan-out (`vp run check -r`, `vp run build -r`) and adds the `setup-vscode` task.

### Plain shared config (no root, no type)

```ts
export default defineConfig(defineVpConfig());
```

### Library package

```ts
export default defineConfig(
  defineVpConfig({
    type: 'lib',
    overrides: {
      pack: { entry: ['src/index.ts'], format: ['esm', 'cjs'] },
    },
  }),
);
```

### Vue library

```ts
export default defineConfig(
  defineVpConfig({
    type: 'lib:vue',
    overrides: {
      pack: { entry: ['src/index.ts'] },
    },
  }),
);
```

### Nuxt app (in `nuxt.config.vite.ts`)

```ts
import { defineConfig as defineVpConfig } from 'orimay-config-vp';

const vpConfig = defineVpConfig({ type: 'nuxt:spa' });
export const vite = { ...vpConfig /* app-specific overrides */ };
```

### Extending arrays without replacing

```ts
// Add a lint ignore pattern without wiping the built-in ones
export default defineConfig(
  defineVpConfig({
    type: 'lib',
    extends: {
      lint: { ignorePatterns: ['custom-generated/**'] },
    },
  }),
);
```

### ignorePatterns shortcut (lint + fmt)

Top-level `ignorePatterns` under `overrides` or `extends` applies to **both** lint and fmt:

```ts
// Replace default ignore patterns for both lint and fmt
defineVpConfig({
  type: 'lib',
  overrides: { ignorePatterns: ['only-this/**'] },
});

// Add ignore patterns to both lint and fmt (keeps defaults)
defineVpConfig({
  type: 'lib',
  extends: { ignorePatterns: ['generated/**', 'vendor/**'] },
});
```

## Options

| Option      | Type                      | Default | Description                                                                  |
| ----------- | ------------------------- | ------- | ---------------------------------------------------------------------------- |
| `type`      | `ProjectType`             | —       | `'lib' \| 'lib:vue' \| 'lib:nuxt' \| 'vue' \| 'nuxt:spa' \| 'nuxt:ssr'`      |
| `root`      | `boolean`                 | `false` | Mark as workspace root — swaps check/build for recursive fan-out             |
| `overrides` | `DeepPartial<UserConfig>` | —       | Replace semantics — applied first, overwrites base values                    |
| `extends`   | `DeepPartial<UserConfig>` | —       | Additive — arrays concatenate, objects deep-merge. Applied AFTER `overrides` |

Both `overrides` and `extends` also accept a top-level `ignorePatterns: string[]` that forwards to
both `lint` and `fmt`.

### Merge order

`base → overrides (replace) → extends (additive)`

`extends` is always applied last so it's never silently lost by a replace in `overrides`.

### Merge strategy

- `lint` — chained through `mergeLintConfigs` (arrays concat, rules deep-merge) for both `overrides`
  and `extends`
- `fmt`, `staged`, `pack` — shallow-merged under `overrides`; recursively deep-merged under
  `extends`
- `run` — shallow-merged with `tasks` combined under `overrides`; recursively deep-merged under
  `extends`
- Arrays — replaced under `overrides`; concatenated under `extends`

## Built-in tasks

Tasks are defined per-package and fanned out recursively at the workspace root.

### Per-package tasks

| Task            | Command                               | When               |
| --------------- | ------------------------------------- | ------------------ |
| `check`         | `vp check --fix`                      | always             |
| `test`          | `vp test --run`                       | always             |
| `test:watch`    | `vp test`                             | always             |
| `test:coverage` | `vp test --coverage`                  | always             |
| `build`         | `vp pack`                             | `type: 'lib*'`     |
| `build`         | `vite build`                          | `type: 'vue'`      |
| `build`         | `nuxt generate`                       | `type: 'nuxt:spa'` |
| `build`         | `nuxt build`                          | `type: 'nuxt:ssr'` |
| `dev`           | `vp pack --watch`                     | `type: 'lib*'`     |
| `dev`           | `vite dev`                            | `type: 'vue'`      |
| `dev`           | `nuxt dev`                            | `type: 'nuxt:*'`   |
| `release`       | check + test + pack + bumpp + publish | `type: 'lib*'`     |

User-provided tasks via `overrides.run.tasks` or `extends.run.tasks` override the defaults.

### Workspace-root tasks

Enabled by `root: true`. Root tasks fan out across all packages.

| Task           | Command           | Purpose                                          |
| -------------- | ----------------- | ------------------------------------------------ |
| `check`        | `vp run check -r` | Recursive check across all workspace packages    |
| `build`        | `vp run build -r` | Recursive build across all workspace packages    |
| `setup-vscode` | `vp-setup-vscode` | Configure VSCode with oxc and install extensions |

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
| `mergeLintConfigs()` | Merge multiple `OxlintConfig` objects (arrays concat)                      |
| `buildRunConfig()`   | Task runner config builder (used internally)                               |
| `DeepPartial<T>`     | Recursive partial type used by `overrides` and `extends`                   |
| `ProjectType`        | Union of supported project types for the `type` option                     |
| `lint`               | Base oxlint config (TS, unicorn, import, jsdoc, promise)                   |
| `vueLint`            | Vue-specific lint rules (applied when `type` selects a Vue/Nuxt variant)   |
| `fmt`                | Oxfmt config (single quotes, semis, trailing commas, Tailwind/import sort) |
| `staged`             | Pre-commit staged checks (`vp check --fix` on JS/TS/Vue)                   |
| `pack`               | tsdown/pack config (applied when `type` is a `lib*` variant)               |
| `ignorePatterns`     | Shared ignore globs (node_modules, dist, .nuxt, etc.)                      |

## tsconfig

Extends the shared base tsconfig:

```json
{ "extends": "orimay-config-vp/tsconfig" }
```

## CLI binaries

Installed to `node_modules/.bin/` when added as a dependency:

| Binary            | Description                                      |
| ----------------- | ------------------------------------------------ |
| `vp-setup-vscode` | Configure VSCode settings and install extensions |

## Peer dependencies

- `vite-plus`
- `oxlint`
- `@stylistic/eslint-plugin`
- `eslint-plugin-perfectionist`

## License

MIT
