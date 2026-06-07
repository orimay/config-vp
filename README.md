# config-vp

One shared [vite-plus](https://viteplus.dev) config for all your packages. Pick a project type and get linting, formatting, testing, building, and ready-to-run tasks — with zero boilerplate per package.

## What you get

- **Linting** — a strict [oxlint](https://oxc.rs) ruleset (TypeScript, unicorn, import, jsdoc, promise) with stylistic and import-sorting rules.
- **Formatting** — an [oxfmt](https://oxc.rs) profile (single quotes, semicolons, trailing commas, Tailwind class sorting, import sorting).
- **Tasks** — `check`, `test`, `build`, `dev`, `release`, and more, tailored to your project type and runnable with `vp run <task>`.
- **Pre-commit checks** — staged files are checked and auto-fixed.
- **VSCode setup** — a one-command task to wire up the oxc extension at your workspace root.

Everything is opinionated and works out of the box. You can still override or extend any piece (see [Customizing](#customizing)).

## Prerequisites

This package is driven by [vite-plus](https://viteplus.dev) — the `vp` CLI that runs your whole dev lifecycle (install, dev server, lint, format, test, build). Install it once, globally:

**Linux / macOS**

```sh
curl -fsSL https://vite.plus | bash
```

**Windows**

```powershell
irm https://viteplus.dev/install.ps1 | iex
```

Check it's available:

```sh
vp --version
```

## Quick start

**1. Add the config to your package:**

```sh
vp add -D config-vp
```

This also pulls in everything the config needs (`oxlint`, `oxfmt`, and the lint plugins). If a compatible `vite-plus` is already in your workspace, that one is reused.

**2. Create `vite.config.ts`:**

```ts
import { defineConfig } from 'config-vp';

const config = defineConfig({ type: 'lib' });
export default config;
```

> **Important:** Assign to a `const` and export it — don't write `export default defineConfig(...)` inline. `vp` reads your default export statically to discover tasks; a direct call hides them and `vp run` reports "Task not found". See [Troubleshooting](#troubleshooting).

**3. Run something:**

```sh
vp run check     # lint + format, with autofix
vp run test      # run tests
vp run build     # build (vp pack / vite build / nuxt build, per type)
```

That's it. Pick the `type` that matches your package below for the right build/dev tasks.

## Project types

Set `type` to match what you're building. It drives Vue lint rules, library packaging, and the `build`/`dev`/`release` tasks.

| `type`          | For                                  | `build`         | `dev`             |
| --------------- | ------------------------------------ | --------------- | ----------------- |
| `lib`           | A TypeScript library                 | `vp pack`       | `vp pack --watch` |
| `lib:vue`       | A Vue component library              | `vp pack`       | `vp pack --watch` |
| `lib:nuxt`      | A Nuxt-targeted library              | `vp pack`       | `vp pack --watch` |
| `vue`           | A Vue (Vite) application             | `vite build`    | `vite dev`        |
| `nuxt:spa`      | A Nuxt app, statically generated     | `nuxt generate` | `nuxt dev`        |
| `nuxt:ssr`      | A Nuxt app, server-side rendered     | `nuxt build`    | `nuxt dev`        |
| no `type` field | Shared root / non-buildable packages | _none_          | _none_            |

### Recipes

**Library** — dual ESM + CJS output:

```ts
import { defineConfig } from 'config-vp';

const config = defineConfig({
  type: 'lib',
  overrides: {
    pack: {
      entry: ['src/index.ts'],
      format: ['esm', 'cjs'],
    },
  },
});
export default config;
```

**Vue library** — same, with `type: 'lib:vue'` for SFC/template lint rules.

```ts
import { defineConfig } from 'config-vp';

const config = defineConfig({
  type: 'lib:vue',
  overrides: {
    pack: {
      entry: ['src/index.ts'],
      format: ['esm', 'cjs'],
    },
  },
});
export default config;
```

**Nuxt app.** Nuxt doesn't read `vite.config.ts` — its Vite settings live under the `vite` key of `nuxt.config.ts`. Build the config in a small `nuxt.config.vite.ts` and wire it in:

```ts
// nuxt.config.vite.ts
import type { NuxtConfig } from 'nuxt/schema';
import { defineConfig } from 'config-vp';

export const vite = defineConfig({
  type: 'nuxt:spa', // or 'nuxt:ssr'
  overrides: {
    // any Vite/vite-plus options the app needs, e.g. plugins, define, test, …
  },
}) as NuxtConfig['vite'];
```

```ts
// nuxt.config.ts
import { defineNuxtConfig } from 'nuxt/config';
import { vite } from './nuxt.config.vite';

export default defineNuxtConfig({ vite });
```

The `export const vite = …` form is itself a const export, so `vp` discovers any `run.tasks` you add through `overrides.run`.

**Plain package** — lint + format + tests only, no build/dev (e.g. a config or scripts-only package). Just call `defineConfig()` with no `type`:

```ts
import { defineConfig } from 'config-vp';

const config = defineConfig();
export default config;
```

## Tasks

Run any task with `vp run <task>`. Tasks are cached and run in dependency order across your workspace.

**Always available:**

| Task            | Command                                | Purpose                          |
| --------------- | -------------------------------------- | -------------------------------- |
| `check`         | `vp check --fix`                       | Lint + format, with autofix      |
| `test`          | `vp test --run --passWithNoTests`      | Run the test suite once          |
| `test:watch`    | `vp test --passWithNoTests`            | Run tests in watch mode          |
| `test:coverage` | `vp test --coverage --passWithNoTests` | Run tests with a coverage report |

> `--passWithNoTests` means a package with no test files passes instead of failing — so `test`/`release` don't break in packages that don't have tests yet.

**Added by `type`:**

| Task | When | Command |
| --- | --- | --- |
| `build` | any `type` | see [Project types](#project-types) |
| `dev` | any `type` | see [Project types](#project-types) |
| `release` | `lib*` types | `vp check --fix && vp test --run --passWithNoTests && vp pack && vpx bumpp && pnpm publish` |

**Workspace root only:**

| Task           | Command           |
| -------------- | ----------------- |
| `setup:vscode` | `vp-setup-vscode` |

`setup:vscode` is added automatically to **workspace roots** (any package with a `pnpm-workspace.yaml` or a `workspaces` field, plus standalone projects). Nested sub-workspaces each get their own. It:

1. Merges oxc settings into `.vscode/settings.json` (preserving your comments).
2. Adds the `VoidZero.vite-plus-extension-pack` recommendation to `.vscode/extensions.json`.
3. Installs the extension via the `code` CLI if available.

> For a whole-workspace lint/format, use the built-in `vp check`. To build every package, use `vp run -r build`.

## Customizing

Two knobs, same shape — they differ only in how they merge:

- **`overrides`** — _replace_ semantics. Your values overwrite the defaults. Applied first.
- **`extends`** — _additive_ semantics. Arrays concatenate, objects deep-merge. Applied last, so it's never clobbered by an override.

```ts
const config = defineConfig({
  type: 'lib',
  overrides: {
    // Replace the pack entry point entirely
    pack: {
      entry: ['src/index.ts'],
      format: ['esm', 'cjs'],
    },
  },
  extends: {
    // Add to the lint config without losing built-ins
    lint: {
      rules: { 'no-console': 'error' },
    },
  },
});
export default config;
```

> `lint` is **always** deep-merged (never fully replaced), even under `overrides` — so you can't accidentally wipe the base ruleset.

### Your existing Vite config goes here

`overrides` and `extends` accept **any** vite-plus `UserConfig` field, not just config-vp's own keys. So a whole normal Vite config — `plugins`, `resolve`, `define`, `server`, `optimizeDeps`, `worker`, `test`, `build`, `run.tasks`, … — drops straight into `extends` (additive) or `overrides` (replacing). There's nothing config-vp-specific to learn: keep writing Vite config, just nest it.

```ts
const config = defineConfig({
  type: 'nuxt:spa',
  extends: {
    plugins: [tailwindcss()],
    define: { 'import.meta.env.VITE_RELEASE': JSON.stringify(release) },
    optimizeDeps: { exclude: ['some-wasm-dep'] },
    server: { fs: { allow: ['../..'] } },
    test, // your vitest config
    run: {
      tasks: {
        preview: { command: 'nuxt preview', cache: false },
        deploy: { command: 'vpx tsx scripts/deploy.ts' },
      },
    },
  },
});
export default config;
```

Your entire app-specific Vite setup lives in `extends`, on top of config-vp's `nuxt:spa` defaults.

### Ignore patterns (lint + format)

A top-level `ignorePatterns` is forwarded to **both** the linter and the formatter:

```ts
defineConfig({
  type: 'lib',
  // Replace the built-in ignore list:
  overrides: { ignorePatterns: ['only-this/**'] },
  // …or add to it, keeping the defaults:
  extends: { ignorePatterns: ['generated/**', 'vendor/**'] },
});
```

### Disable packaging

A `lib*` type includes packaging by default. Turn it off with `pack: false`:

```ts
defineConfig({
  type: 'lib',
  overrides: { pack: false },
});
```

## Options

| Option | Type | Description |
| --- | --- | --- |
| `type` | `ProjectType` | `'lib' \| 'lib:vue' \| 'lib:nuxt' \| 'vue' \| 'nuxt:spa' \| 'nuxt:ssr'`. Omit for shared/root packages. |
| `overrides` | object | Replace-semantics customizations. Accepts `ignorePatterns` and `pack: false`. |
| `extends` | object | Additive customizations, applied after `overrides`. Same shape. |

### Merge reference

Order: `base → overrides (replace) → extends (additive)`.

| Key             | Under `overrides`                     | Under `extends`      |
| --------------- | ------------------------------------- | -------------------- |
| `lint`          | arrays concat, rules deep-merge       | same                 |
| `fmt`           | shallow-merge                         | recursive deep-merge |
| `pack`          | shallow-merge (or `false` to disable) | recursive deep-merge |
| `staged`        | shallow-merge                         | recursive deep-merge |
| `run`           | shallow-merge, tasks combined         | recursive deep-merge |
| arrays (others) | replace                               | concatenate          |

## Default ignore patterns

The base list applied to both linting and formatting (override or extend it via the [ignore-patterns shortcut](#ignore-patterns-lint--format)):

```
*.log*               **/.output          **/.vp-tsconfig
**/.nuxt-storybook    **/node_modules     **/.vp-tmp-vite
**/.nuxt              **/dist             .env
**/.nitro            **/.vue-types        package-lock.json
**/.cache                                 pnpm-lock.yaml
```

## API

The package exports a single function, `defineConfig`, along with its `ProjectType` and `ConfigOptions` types for annotation.

## Troubleshooting

### `vp run <task>` says "Task not found" (but `vp pack` works)

Your config almost certainly uses an inline default export. `vp` discovers tasks by statically reading the default export, and a direct call expression hides them. Use the `const` form:

```ts
// ❌ tasks are invisible to `vp run`
export default defineConfig({ type: 'lib' });

// ✅ assign, then export
const config = defineConfig({ type: 'lib' });
export default config;
```

### Tasks show up duplicated or ambiguous across the workspace

Every workspace package needs a unique `name` in its `package.json`. An unnamed package (commonly the repo root) registers its tasks without a namespace, colliding with others. Give the root a name, e.g. `"name": "my-workspace-root"`.

### `vp` crashes with `Cannot convert undefined or null to object`

The globally-installed `vp` and your workspace's `vite-plus` are different versions. Match the workspace `vite-plus` (in `package.json` and any `pnpm.overrides`) to `vp --version`, then run `vp install`.

## License

MIT
