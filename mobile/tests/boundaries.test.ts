import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { describe, expect, it } from 'vitest';

const MOBILE_ROOT = resolve(__dirname, '..');
const SCAN_DIRS = ['src', 'tests'];

function filesUnder(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) return filesUnder(path);
    return /\.(ts|tsx)$/.test(entry) ? [path] : [];
  });
}

const sources = SCAN_DIRS.flatMap((dir) =>
  filesUnder(join(MOBILE_ROOT, dir)),
).map((path) => ({
  path,
  text: readFileSync(path, 'utf8'),
}));

describe('mobile package boundaries', () => {
  it('has source files to scan', () => {
    expect(sources.length).toBeGreaterThan(0);
  });

  it('never calls chrome APIs', () => {
    const offenders = sources
      .filter((file) => /\bchrome\s*\./.test(file.text))
      .map((file) => file.path);

    expect(offenders).toEqual([]);
  });

  it('imports only lib from the extension, never app/entrypoints/features', () => {
    const specifier =
      /(?:from\s*|import\s*\(\s*|require\s*\(\s*)['"]([^'"]+)['"]/g;
    const offenders: string[] = [];

    for (const file of sources) {
      for (const match of file.text.matchAll(specifier)) {
        const target = match[1];
        if (
          target.startsWith('@riff/') &&
          !target.startsWith('@riff/lib/')
        ) {
          offenders.push(`${file.path}: ${target}`);
          continue;
        }
        if (target.startsWith('.')) {
          const resolved = resolve(dirname(file.path), target);
          if (
            resolved !== MOBILE_ROOT &&
            !resolved.startsWith(MOBILE_ROOT + sep)
          ) {
            offenders.push(`${file.path}: ${target}`);
          }
        }
      }
    }

    expect(offenders).toEqual([]);
  });
});
