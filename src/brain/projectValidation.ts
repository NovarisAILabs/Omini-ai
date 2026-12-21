import path from 'node:path';

export type GeneratedFile = { path: string; language?: string; content: string; [key: string]: unknown };
export type ProjectValidation = { passed: boolean; checks: string[]; issues: string[] };

export function normalizeGeneratedFiles<T extends GeneratedFile>(files: T[]): T[] {
  if (!Array.isArray(files) || files.length === 0 || files.length > 12) {
    throw new Error('Generated project must contain between 1 and 12 files.');
  }
  const normalized = files.map((file) => {
    const filePath = file.path.replaceAll(String.fromCharCode(92), '/').replace(/^\.\/+/, '');
    if (!filePath || filePath.length > 180 || filePath.startsWith('/') ||
      filePath.split('/').some((part) => !part || part === '..' || part === '.') ||
      /^[a-z]+:/i.test(filePath) || filePath.includes(String.fromCharCode(0))) {
      throw new Error('AI Brain produced an unsafe project path.');
    }
    if (file.content.length > 18_000) throw new Error('A generated file exceeds the 18,000-character file budget.');
    if (file.content.includes(String.fromCharCode(0))) throw new Error('A generated file contains a NUL byte.');
    return { ...file, path: filePath };
  });
  const totalCharacters = normalized.reduce((sum, file) => sum + file.content.length, 0);
  if (totalCharacters > 100_000) throw new Error('Generated project is too large. Please shorten the requested application and try again.');
  if (new Set(normalized.map((file) => file.path.toLowerCase())).size !== normalized.length) {
    throw new Error('Generated project contains duplicate file paths.');
  }
  return normalized;
}

export function validateGeneratedProject(files: GeneratedFile[]): ProjectValidation {
  const issues: string[] = [];
  const checks: string[] = [];
  const paths = new Set(files.map((file) => file.path.toLowerCase()));
  if (paths.size !== files.length) issues.push('Two or more generated files use the same path (case-insensitive).');
  else checks.push('Generated file paths are unique, including case-insensitive collisions.');
  const totalCharacters = files.reduce((sum, file) => sum + file.content.length, 0);
  if (totalCharacters > 100_000) issues.push('Generated source exceeds the 100,000-character project budget.');
  else checks.push('Generated source is within the 100,000-character project budget.');
  if (files.some((file) => file.content.includes(String.fromCharCode(0)))) issues.push('A generated file contains a NUL byte and cannot be safely treated as text.');
  else checks.push('Generated files contain text-safe content.');
  const candidatesFor = (base: string) => [base, ...['.ts', '.tsx', '.js', '.jsx', '.json', '.css', '.scss', '.html'].map((ext) => base + ext), ...['index.ts', 'index.tsx', 'index.js', 'index.jsx'].map((name) => base.replace(/\/$/, '') + '/' + name)];
  for (const file of files) {
    const imports = file.content.matchAll(/(?:from\s*|import\s*\()\s*['"]([^'"]+)['"]/g);
    for (const match of imports) {
      const specifier = match[1];
      if (!specifier.startsWith('.')) continue;
      const resolved = path.posix.normalize(path.posix.join(path.posix.dirname(file.path), specifier));
      if (!candidatesFor(resolved).some((candidate) => paths.has(candidate.toLowerCase()))) {
        issues.push(file.path + ' imports missing local module ' + specifier + '.');
      }
    }
    if (/(?:api[_-]?key|client[_-]?secret|password|access[_-]?token)\s*[:=]\s*['"][^'"]{12,}['"]/i.test(file.content)) {
      issues.push(file.path + ' may contain a hard-coded credential; move secrets to a server-side environment variable.');
    }
  }
  checks.push('Relative imports were checked against generated files; package imports are external dependencies.');
  checks.push('Generated source was scanned for obvious hard-coded credentials.');
  if (files.some((file) => /(^|\/)index\.html$/i.test(file.path))) checks.push('An HTML entry document is present.');
  else checks.push('No index.html entry document was supplied; use the framework entry point described in setup.');
  return { passed: issues.length === 0, checks, issues: [...new Set(issues)].slice(0, 20) };
}
