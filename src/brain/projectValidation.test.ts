import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeGeneratedFiles, validateGeneratedProject } from './projectValidation';

const file = (path: string, content = '') => ({ path, language: 'typescript', content, purpose: 'test' });

test('normalizes safe Windows-style relative paths', () => {
  assert.equal(normalizeGeneratedFiles([file('src\\App.tsx')])[0].path, 'src/App.tsx');
});

test('rejects traversal, absolute paths, and URI schemes', () => {
  for (const unsafe of ['../secret.txt', '/etc/passwd', 'C:/secret.txt', 'https://example.com/a', 'src/../secret.ts']) {
    assert.throws(() => normalizeGeneratedFiles([file(unsafe)]), /unsafe project path/);
  }
});

test('rejects case-insensitive duplicate paths', () => {
  assert.throws(() => normalizeGeneratedFiles([file('src/App.tsx'), file('src/app.tsx')]), /duplicate file paths/);
});

test('enforces file-count and source-size budgets', () => {
  assert.throws(() => normalizeGeneratedFiles(Array.from({ length: 13 }, (_, i) => file('f' + i + '.ts'))), /between 1 and 12/);
  assert.throws(() => normalizeGeneratedFiles([file('large.ts', 'x'.repeat(18_001))]), /18,000-character/);
  assert.throws(() => normalizeGeneratedFiles([file('a.ts', 'x'.repeat(18_000)), file('b.ts', 'y'.repeat(18_000)), file('c.ts', 'z'.repeat(18_000)), file('d.ts', 'w'.repeat(18_000)), file('e.ts', 'v'.repeat(18_000)), file('f.ts', 'u'.repeat(10_001))]), /100,000-character/);
});

test('allows installed package imports but catches missing relative imports', () => {
  const files = [file('src/main.tsx', "import React from 'react'; import { Widget } from './Widget';")];
  const result = validateGeneratedProject(files);
  assert.equal(result.passed, false);
  assert.match(result.issues.join(' '), /missing local module \.\/Widget/);
  assert.equal(validateGeneratedProject([file('src/main.tsx', "import React from 'react';"), file('src/Widget.tsx')]).passed, true);
});

test('flags obvious hard-coded credentials and NUL bytes', () => {
  const result = validateGeneratedProject([
    file('src/config.ts', "const api_key = '12345678901234567890';"),
    file('src/data.txt', 'bad\0text'),
  ]);
  assert.equal(result.passed, false);
  assert.match(result.issues.join(' '), /hard-coded credential/);
  assert.match(result.issues.join(' '), /NUL byte/);
});
