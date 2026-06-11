#!/usr/bin/env node
/* eslint-disable typescript-eslint/no-unsafe-assignment, typescript-eslint/no-unsafe-argument, typescript-eslint/no-unsafe-member-access, typescript-eslint/no-unsafe-call, typescript-eslint/no-unsafe-return */

import { isCancel, multiselect } from '@clack/prompts';
import { applyEdits, modify, parse } from 'jsonc-parser';
import { execSync } from 'node:child_process';
import { existsSync, mkdirSync, openSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { ReadStream, WriteStream } from 'node:tty';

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

// Optional editor color tweaks, offered interactively. Each chosen set is merged into
// workbench.colorCustomizations (your existing customizations are preserved).
const COLOR_OPTIONS = [
  {
    label: 'Blue git decorations',
    hint: 'modified files read as "changed", not "warning"',
    colors: {
      'gitDecoration.modifiedResourceForeground': '#73b7f2',
      'gitDecoration.stageModifiedResourceForeground': '#73b7f2',
    },
  },
  {
    label: 'Hide warning highlights',
    hint: 'transparent editorWarning — hides the auto-fixable lint warnings',
    colors: { 'editorWarning.foreground': '#fff0' },
  },
];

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

/**
 * Streams for an interactive prompt. Uses stdin/stdout when stdin is a TTY; otherwise opens
 * the controlling terminal directly (`/dev/tty`, or the console on Windows) so prompts work
 * even when a task runner like `vpr` pipes stdio. Returns undefined when no terminal exists.
 */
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
  const inPath = isWindows ? '\\\\.\\CONIN$' : '/dev/tty';
  const outPath = isWindows ? '\\\\.\\CONOUT$' : '/dev/tty';
  try {
    // tty.ReadStream/WriteStream (not fs streams) so the prompt can enter raw mode.
    const input = new ReadStream(openSync(inPath, 'r'));
    const output = new WriteStream(openSync(outPath, 'w'));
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

/** Ask (only when interactive) which color tweaks to apply; returns the merged color map. */
async function promptColorCustomizations(settingsPath) {
  const raw = existsSync(settingsPath)
    ? parse(readFileSync(settingsPath, 'utf8'))?.['workbench.colorCustomizations']
    : undefined;
  const existing = typeof raw === 'object' && raw !== null ? raw : {};
  // Don't offer (or override) an option the user has already set to their liking.
  const pending = COLOR_OPTIONS.filter(option =>
    Object.keys(option.colors).every(key => !(key in existing)),
  );
  if (pending.length === 0) return {};

  const terminal = openTerminal();
  if (!terminal) return {};
  try {
    const chosen = await multiselect({
      message: 'Optional editor color tweaks',
      options: pending.map((option, index) => ({
        value: index,
        label: option.label,
        hint: option.hint,
      })),
      initialValues: pending.map((_, index) => index),
      required: false,
      input: terminal.input,
      output: terminal.output,
    });
    if (isCancel(chosen)) return {};
    const selected = {};
    for (const index of chosen) Object.assign(selected, pending[index].colors);
    return selected;
  } finally {
    terminal.close();
  }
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

// 3. Offer optional editor color tweaks (interactive) and merge the chosen ones.
const colorCustomizations = await promptColorCustomizations(join(vscodeDir, 'settings.json'));
const colorEntries = Object.entries(colorCustomizations).map(([key, value]) => [
  ['workbench.colorCustomizations', key],
  value,
]);
if (colorEntries.length > 0) {
  mergeJsonc(join(vscodeDir, 'settings.json'), colorEntries);
  console.log(`Applied ${colorEntries.length} color customization(s).`);
}

// 4. Add extension to .vscode/extensions.json recommendations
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

// 5. Install the extension via the `code` CLI — but only if it isn't already installed.
// Re-running `code --reuse-window --install-extension` can pop open a new editor window (notably on
// Windows); skipping when present avoids that, and `--reuse-window` keeps any unavoidable
// launch in the current window rather than a new one.
try {
  const installed = execSync('code --reuse-window --list-extensions', {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  })
    .split('\n')
    .map(line => line.trim().toLowerCase());
  if (installed.includes(EXTENSION_ID.toLowerCase())) {
    console.log(`${EXTENSION_ID} already installed.`);
  } else {
    execSync(`code --reuse-window --install-extension ${EXTENSION_ID} --force`, {
      stdio: 'inherit',
    });
  }
} catch {
  console.log(`Could not install extension automatically. Install it manually: ${EXTENSION_ID}`);
}
