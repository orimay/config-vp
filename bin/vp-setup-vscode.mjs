#!/usr/bin/env node
/* eslint-disable typescript-eslint/no-unsafe-assignment, typescript-eslint/no-unsafe-argument, typescript-eslint/no-unsafe-member-access, typescript-eslint/no-unsafe-call */

import { applyEdits, modify } from 'jsonc-parser';
import { execSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const EXTENSION_ID = 'VoidZero.vite-plus-extension-pack';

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
if (!existsSync('.vscode')) mkdirSync('.vscode');

// 2. Update .vscode/settings.json with oxc settings
const settingsEntries = Object.entries(OXC_SETTINGS).flatMap(([key, value]) => {
  if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
    return Object.entries(value).map(([subKey, subValue]) => [[key, subKey], subValue]);
  }
  return [[[key], value]];
});
mergeJsonc('.vscode/settings.json', settingsEntries);
console.log('VSCode settings updated with oxc configuration.');

// 3. Add extension to .vscode/extensions.json recommendations
const extensionsPath = '.vscode/extensions.json';
let extText = existsSync(extensionsPath)
  ? readFileSync(extensionsPath, 'utf8')
  : '{"recommendations":[]}';
const extJson = JSON.parse(
  extText
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '')
    .replace(/,\s*([}\]])/g, '$1'),
);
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
