#!/usr/bin/env node
/* eslint-disable typescript-eslint/no-unsafe-assignment, typescript-eslint/no-unsafe-argument, typescript-eslint/no-unsafe-member-access, typescript-eslint/no-unsafe-call, typescript-eslint/no-unsafe-return */

import { applyEdits, modify, parse } from 'jsonc-parser';
import { execSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const EXTENSION_ID = 'VoidZero.vite-plus-extension-pack';

/** Walk up from cwd until a directory containing .vscode/ is found, or return cwd. */
function findVscodeRoot() {
  let dir = process.cwd();
  while (true) {
    if (existsSync(join(dir, '.vscode'))) break;
    const parent = dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return dir;
}

const vscodeDir = join(findVscodeRoot(), '.vscode');

const OXC_SETTINGS = {
  'editor.defaultFormatter': 'oxc.oxc-vscode',
  'editor.formatOnSave': true,
  'editor.formatOnSaveMode': 'file',
  'editor.codeActionsOnSave': {
    'source.fixAll.oxc': 'explicit',
  },
  'oxc.enable': true,
  'oxc.typeAware': true,
};

const FORMAT_OPTIONS = { tabSize: 2, insertSpaces: true };

/** Apply key-value pairs to a JSONC file in-place, preserving comments. */
function mergeJsonc(filePath, entries) {
  let text = existsSync(filePath) ? readFileSync(filePath, 'utf8') : '{}';
  for (const [path, value] of entries) {
    const edits = modify(text, path, value, { formattingOptions: FORMAT_OPTIONS });
    text = applyEdits(text, edits);
  }
  writeFileSync(filePath, text);
}

// 1. Ensure .vscode dir exists
if (!existsSync(vscodeDir)) mkdirSync(vscodeDir);

// 2. Update .vscode/settings.json with oxc settings
const settingsEntries = Object.entries(OXC_SETTINGS).flatMap(([key, value]) => {
  if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
    return Object.entries(value).map(([subKey, subValue]) => [[key, subKey], subValue]);
  }
  return [[[key], value]];
});
mergeJsonc(join(vscodeDir, 'settings.json'), settingsEntries);
console.log('VSCode settings updated with oxc configuration.');

// 3. Add extension to .vscode/extensions.json recommendations
const extensionsPath = join(vscodeDir, 'extensions.json');
let extText = existsSync(extensionsPath)
  ? readFileSync(extensionsPath, 'utf8')
  : '{"recommendations":[]}';
const extJson = parse(extText);
const recs = extJson.recommendations ?? [];
if (!recs.includes(EXTENSION_ID)) {
  const edits = modify(extText, ['recommendations', recs.length], EXTENSION_ID, {
    formattingOptions: FORMAT_OPTIONS,
    isArrayInsertion: true,
  });
  extText = applyEdits(extText, edits);
  writeFileSync(extensionsPath, extText);
  console.log(`Added ${EXTENSION_ID} to extensions.json recommendations.`);
} else {
  console.log(`${EXTENSION_ID} already in extensions.json recommendations.`);
}

// 4. Install extension if `code` CLI is available
try {
  execSync(`code --install-extension ${EXTENSION_ID} --force`, { stdio: 'inherit' });
} catch {
  console.log(`Could not install extension automatically. Install it manually: ${EXTENSION_ID}`);
}
