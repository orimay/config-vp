#!/usr/bin/env node
/* eslint-disable typescript-eslint/no-unsafe-assignment, typescript-eslint/no-unsafe-argument, typescript-eslint/no-unsafe-member-access, typescript-eslint/no-unsafe-call, typescript-eslint/no-unsafe-return */

import { isCancel, multiselect } from '@clack/prompts';
import { applyEdits, modify, parse } from 'jsonc-parser';
import { execSync } from 'node:child_process';
import { existsSync, mkdirSync, openSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { ReadStream, WriteStream } from 'node:tty';

const EXTENSION_ID = 'VoidZero.vite-plus-extension-pack';
const FORMAT_OPTIONS = { tabSize: 2, insertSpaces: true };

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
const settingsPath = join(vscodeDir, 'settings.json');
const extensionsPath = join(vscodeDir, 'extensions.json');

const OXC_SETTINGS = {
  'editor.defaultFormatter': 'oxc.oxc-vscode',
  'editor.formatOnSave': true,
  'editor.formatOnSaveMode': 'file',
  'editor.codeActionsOnSave': { 'source.fixAll.oxc': 'explicit' },
  'oxc.enable': true,
  'oxc.typeAware': true,
};
const GIT_COLORS = {
  'gitDecoration.modifiedResourceForeground': '#73b7f2',
  'gitDecoration.stageModifiedResourceForeground': '#73b7f2',
};
const WARN_COLORS = { 'editorWarning.foreground': '#fff0' };

/** Parse a JSONC file, or undefined if absent/invalid. */
function readJsonc(filePath) {
  if (!existsSync(filePath)) return undefined;
  try {
    return parse(readFileSync(filePath, 'utf8'));
  } catch {
    return undefined;
  }
}

/** Apply [path, value] edits to a JSONC file in-place, preserving comments. */
function mergeJsonc(filePath, entries) {
  mkdirSync(dirname(filePath), { recursive: true });
  let text = existsSync(filePath) ? readFileSync(filePath, 'utf8') : '{}';
  for (const [path, value] of entries) {
    text = applyEdits(text, modify(text, path, value, { formattingOptions: FORMAT_OPTIONS }));
  }
  writeFileSync(filePath, text);
}

/** Flatten a one-level-nested settings object into modify() [path, value] entries. */
function settingsEntries(settings) {
  return Object.entries(settings).flatMap(([key, value]) => {
    if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
      return Object.entries(value).map(([sub, subValue]) => [[key, sub], subValue]);
    }
    return [[[key], value]];
  });
}

/** Entries that merge a color map into workbench.colorCustomizations. */
function colorEntries(colors) {
  return Object.entries(colors).map(([key, value]) => [
    ['workbench.colorCustomizations', key],
    value,
  ]);
}

function hasColors(colors) {
  const existing = readJsonc(settingsPath)?.['workbench.colorCustomizations'];
  if (typeof existing !== 'object' || existing === null) return false;
  return Object.keys(colors).every(key => key in existing);
}

function addRecommendation() {
  let text = existsSync(extensionsPath)
    ? readFileSync(extensionsPath, 'utf8')
    : '{"recommendations":[]}';
  const recs = parse(text)?.recommendations ?? [];
  if (recs.includes(EXTENSION_ID)) return;
  text = applyEdits(
    text,
    modify(text, ['recommendations', recs.length], EXTENSION_ID, {
      formattingOptions: FORMAT_OPTIONS,
      isArrayInsertion: true,
    }),
  );
  mkdirSync(vscodeDir, { recursive: true });
  writeFileSync(extensionsPath, text);
}

function installExtension() {
  // `--reuse-window` asks VS Code to act in the current window rather than opening a new one
  // (notably on Windows); the install is skipped when the extension is already present.
  try {
    const installed = execSync('code --reuse-window --list-extensions', {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    })
      .split('\n')
      .map(line => line.trim().toLowerCase());
    if (!installed.includes(EXTENSION_ID.toLowerCase())) {
      execSync(`code --reuse-window --install-extension ${EXTENSION_ID} --force`, {
        stdio: 'inherit',
      });
    }
  } catch {
    console.log(`Could not install extension automatically. Install it manually: ${EXTENSION_ID}`);
  }
}

/** Streams for an interactive prompt; uses the controlling terminal so prompts work under `vpr`. */
function openTerminal() {
  if (process.stdin.isTTY) {
    return {
      input: process.stdin,
      output: process.stdout,
      close() {
        // stdin/stdout are shared — nothing to close
      },
    };
  }
  const isWindows = process.platform === 'win32';
  try {
    const input = new ReadStream(openSync(isWindows ? '\\\\.\\CONIN$' : '/dev/tty', 'r'));
    const output = new WriteStream(openSync(isWindows ? '\\\\.\\CONOUT$' : '/dev/tty', 'w'));
    return {
      input,
      output,
      close() {
        input.destroy();
        output.destroy();
      },
    };
  } catch {
    return undefined;
  }
}

const actions = [
  {
    label: 'oxc editor settings (format on save, fix-all)',
    isApplied: () => readJsonc(settingsPath)?.['oxc.enable'] === true,
    apply: () => {
      mergeJsonc(settingsPath, settingsEntries(OXC_SETTINGS));
    },
  },
  {
    label: 'Recommend & install the vite-plus extension',
    isApplied: () => (readJsonc(extensionsPath)?.recommendations ?? []).includes(EXTENSION_ID),
    apply: () => {
      addRecommendation();
      installExtension();
    },
  },
  {
    label: 'Blue git decorations (modified ≠ warning)',
    isApplied: () => hasColors(GIT_COLORS),
    apply: () => {
      mergeJsonc(settingsPath, colorEntries(GIT_COLORS));
    },
  },
  {
    label: 'Hide warning highlights (transparent editorWarning)',
    isApplied: () => hasColors(WARN_COLORS),
    apply: () => {
      mergeJsonc(settingsPath, colorEntries(WARN_COLORS));
    },
  },
];

mkdirSync(vscodeDir, { recursive: true });

const allIndexes = actions.map((_, index) => index);
let selected = allIndexes;

const terminal = openTerminal();
if (terminal) {
  try {
    const chosen = await multiselect({
      message: 'VS Code setup — choose what to apply',
      options: actions.map((action, index) => ({
        value: index,
        label: action.label,
        hint: action.isApplied() ? 'already applied' : undefined,
      })),
      initialValues: allIndexes, // everything enabled by default
      required: false,
      input: terminal.input,
      output: terminal.output,
    });
    selected = isCancel(chosen) ? [] : chosen;
  } finally {
    terminal.close();
  }
}

if (selected.length === 0) {
  console.log('Nothing selected.');
} else {
  for (const index of selected) {
    actions[index].apply();
    console.log(`✓ ${actions[index].label}`);
  }
}
