import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

const repoRoot = path.resolve(import.meta.dirname, '..');
const ignoredDirectories = new Set(['.git', 'node_modules', 'dist', 'build', 'coverage']);
const legalAttributionFiles = new Set(['LICENSE', 'NOTICE.md', 'plugin-sdk/LICENSE']);
const ignoredFiles = new Set(['scripts/check-project-identity.mjs']);
const forbidden = [
  ['Ko-fi funding link', /https?:\/\/(?:www\.)?ko-fi\.com/i],
  ['Buy Me a Coffee funding link', /https?:\/\/(?:www\.)?buymeacoffee\.com/i],
  ['third-party Discord invite', /https?:\/\/discord\.gg/i],
  ['original project repository link', /github\.com\/mauriceboe\/TREK/i],
  ['original container image', /mauriceboe\/trek/i],
  ['malformed GitHub container link', /github\.com\/ghcr\.io/i],
  ['retired funding notice', /system_notice\.thank_you_support/i],
];

async function* walk(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (entry.isDirectory() && ignoredDirectories.has(entry.name)) continue;
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) yield* walk(fullPath);
    else if (entry.isFile()) yield fullPath;
  }
}

const failures = [];
for await (const file of walk(repoRoot)) {
  const relativePath = path.relative(repoRoot, file).replaceAll(path.sep, '/');
  if (
    legalAttributionFiles.has(relativePath) ||
    ignoredFiles.has(relativePath) ||
    relativePath.endsWith('package-lock.json')
  ) continue;

  let content;
  try {
    content = await readFile(file, 'utf8');
  } catch {
    continue;
  }
  if (content.includes('\0')) continue;

  for (const [label, pattern] of forbidden) {
    if (pattern.test(content)) failures.push(`${relativePath}: ${label}`);
  }
}

if (failures.length > 0) {
  console.error('[identity] Forbidden legacy project references found:');
  for (const failure of failures) console.error(`- ${failure}`);
  process.exitCode = 1;
} else {
  console.log('[identity] No legacy funding or project links found.');
}
