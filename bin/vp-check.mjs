#!/usr/bin/env node

import { execSync } from 'node:child_process';
import { existsSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const vue = process.argv.includes('--vue');

// 1. Generate lint/fmt configs
//    If VP_LINT is set (base64-encoded JSON from defineConfig), use it directly.
//    Otherwise fall back to merging base exports (for projects not using defineConfig).
const config = await import('orimay-config-vp');
let lintConfig;

if (process.env.VP_LINT) {
  lintConfig = JSON.parse(Buffer.from(process.env.VP_LINT, 'base64').toString());
} else {
  lintConfig = vue ? config.mergeLintConfigs(config.lint, config.vueLint) : config.lint;
}

writeFileSync('.oxlintrc.json', JSON.stringify(lintConfig, null, 2) + '\n');
writeFileSync('.oxfmtrc.json', JSON.stringify(config.fmt, null, 2) + '\n');

// 2. Hide vite.config.ts bridge during lint/fmt (it's for vp task discovery only)
const hasBridge = existsSync('vite.config.ts') && existsSync('nuxt.config.ts');
if (hasBridge) {
  renameSync('vite.config.ts', '.vite.config.ts.bridge');
}

// 3. Vue type generation (non-Nuxt Vue projects only)
if (vue && !existsSync('.nuxt')) {
  try {
    execSync('ls *.vue **/*.vue', { stdio: 'ignore' });
    execSync(
      'vue-tsc --declaration --emitDeclarationOnly --incremental --declarationDir .vue-types --tsBuildInfoFile .vue-types/.tsbuildinfo',
      { stdio: 'inherit' },
    );
  } catch {
    // no .vue files found — skip vue-tsc
  }
}

// 4. Lint + format
//    Resolve tsconfig for oxlint type-aware linting
let tsconfig = '';
if (existsSync('.nuxt/tsconfig.app.json')) {
  tsconfig = '--tsconfig .nuxt/tsconfig.app.json';
} else if (existsSync('.vue-types')) {
  tsconfig = '--tsconfig .vue-types/tsconfig.lint.json';
} else if (existsSync('tsconfig.json')) {
  tsconfig = '--tsconfig tsconfig.json';
}

// Collect source files explicitly — oxlint's directory walker fails in monorepo
// subpackages when a parent .gitignore excludes the package directory.
const LINT_EXTENSIONS = new Set(['.mjs', '.mts', '.ts', '.tsx', '.vue']);
const IGNORE_DIRS = new Set(['.cache', '.nuxt', '.output', '.vue-types', 'dist', 'node_modules']);

/** Recursively collect lintable files */
function collectFiles(dir) {
  const results = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!IGNORE_DIRS.has(entry.name)) results.push(...collectFiles(full));
    } else if (LINT_EXTENSIONS.has(full.slice(full.lastIndexOf('.')))) {
      results.push(full);
    }
  }
  return results;
}

const files = collectFiles('.');
const filePaths = files.length > 0 ? files.join(' ') : '';

try {
  if (filePaths) {
    execSync(`vp lint -c .oxlintrc.json ${tsconfig} --fix ${filePaths}`, { stdio: 'inherit' });
  }
  execSync('vp fmt', { stdio: 'inherit' });
} finally {
  // 5. Restore bridge
  if (hasBridge) {
    renameSync('.vite.config.ts.bridge', 'vite.config.ts');
  }
}
