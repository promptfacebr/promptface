import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  DEFAULT_THEME,
  getNextTheme,
  getThemeShortLabel,
  getThemeToggleLabel,
  resolveStoredTheme,
} from './theme';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SRC_ROOT = path.resolve(__dirname, '..');

function collectSourceFiles(dir: string): string[] {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === 'dist') continue;
      files.push(...collectSourceFiles(fullPath));
    } else if (
      (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) &&
      !entry.name.endsWith('.test.ts')
    ) {
      files.push(fullPath);
    }
  }
  return files;
}

function extractClassLiterals(source: string): string[] {
  const literals: string[] = [];
  const pattern = /'([^'\\\n]*(?:\\.[^'\\\n]*)*)'|"([^"\\\n]*(?:\\.[^"\\\n]*)*)"|`([^`\\]*(?:\\.[^`\\]*)*)`/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(source)) !== null) {
    const value = match[1] ?? match[2] ?? match[3] ?? '';
    if (value.includes('dark:') && value.includes('hover:')) {
      literals.push(value);
    }
  }
  return literals;
}

const UNSAFE_DARK_TEXT_HOVER_RE =
  /(?:^|\s)((?:group-)?hover:text-(?:slate|gray|zinc|neutral|stone|violet|purple|indigo|blue|emerald|amber|red|rose)-(?:600|700|800|900|950)|(?:group-)?hover:text-black)(?=$|\s)/g;

const UNSAFE_PALE_BG_HOVER_RE =
  /(?:^|\s)((?:group-)?hover:bg-(?:white|slate-50|slate-100|slate-200|gray-50|gray-100|gray-200|violet-50|violet-100|red-50|red-100|amber-50|amber-100|emerald-50|emerald-100))(?=$|\s)/g;

test('resolveStoredTheme defaults to dark when storage is empty or invalid', () => {
  assert.equal(resolveStoredTheme(null), DEFAULT_THEME);
  assert.equal(resolveStoredTheme(undefined), 'dark');
  assert.equal(resolveStoredTheme('sepia'), 'dark');
  assert.equal(resolveStoredTheme('light'), 'light');
  assert.equal(resolveStoredTheme('dark'), 'dark');
});

test('getNextTheme toggles between dark and light', () => {
  assert.equal(getNextTheme('dark'), 'light');
  assert.equal(getNextTheme('light'), 'dark');
});

test('theme labels describe the target mode in Portuguese', () => {
  assert.match(getThemeToggleLabel('dark'), /claro|alto contraste/i);
  assert.match(getThemeToggleLabel('light'), /escuro/i);
  assert.equal(getThemeShortLabel('dark'), 'Alto contraste');
  assert.equal(getThemeShortLabel('light'), 'Modo escuro');
});

test('dark-mode interactive elements always define dark:hover contrast overrides', () => {
  const files = collectSourceFiles(SRC_ROOT);
  const violations: string[] = [];

  for (const filePath of files) {
    const content = fs.readFileSync(filePath, 'utf8');
    const relPath = path.relative(SRC_ROOT, filePath);

    for (const literal of extractClassLiterals(content)) {
      const normalized = literal.replace(/\$\{[^}]*\}/g, ' ').replace(/\s+/g, ' ');
      const darkTextMatches = [...normalized.matchAll(UNSAFE_DARK_TEXT_HOVER_RE)].map((m) => m[1]);
      if (
        darkTextMatches.length > 0 &&
        !normalized.includes('dark:hover:text-') &&
        !normalized.includes('dark:group-hover:text-')
      ) {
        violations.push(`${relPath}: dark hover text without dark:hover:text-* -> ${darkTextMatches.join(', ')}`);
      }

      const paleBgMatches = [...normalized.matchAll(UNSAFE_PALE_BG_HOVER_RE)].map((m) => m[1]);
      if (
        paleBgMatches.length > 0 &&
        !normalized.includes('dark:hover:bg-') &&
        !normalized.includes('dark:group-hover:bg-')
      ) {
        violations.push(`${relPath}: pale hover bg without dark:hover:bg-* -> ${paleBgMatches.join(', ')}`);
      }
    }
  }

  assert.deepEqual(violations, []);
});

