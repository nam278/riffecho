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
  // Extension presentation leaves mobile imports directly: shadcn/ui
  // primitives and shared components under repo-root `components/`
  // (`@riff/components/...`). Everything else from the extension must
  // come through `@riff/lib/*` — never `features/`, `app/`,
  // `entrypoints/`, which pull Chrome-only wiring.
  it('has source files to scan', () => {
    expect(sources.length).toBeGreaterThan(0);
  });

  it('never calls chrome APIs', () => {
    const offenders = sources
      .filter((file) => /\bchrome\s*\./.test(file.text))
      .map((file) => file.path);

    expect(offenders).toEqual([]);
  });

  it('reaches native plugins only through src/platform', () => {
    const native =
      /^import(?! type)[^;]*?from\s*['"]@(capacitor|capgo|capawesome|aparajita)[^'"]*['"]/gm;
    const offenders = sources
      .filter(
        (file) =>
          file.path.startsWith(join(MOBILE_ROOT, 'src') + sep) &&
          !file.path.startsWith(join(MOBILE_ROOT, 'src', 'platform') + sep),
      )
      .filter((file) => file.text.match(native) !== null)
      .map((file) => file.path);

    expect(offenders).toEqual([]);
  });

  it('imports only lib + allowlisted shared components from the extension, never app/entrypoints/features', () => {
    const specifier =
      /(?:from\s*|import\s*\(\s*|require\s*\(\s*)['"]([^'"]+)['"]/g;
    const offenders: string[] = [];

    for (const file of sources) {
      for (const match of file.text.matchAll(specifier)) {
        const target = match[1];
        // The helpers the two apps' tests share, never the app itself.
        const testHelper =
          target.startsWith('@riff/tests-support/') &&
          file.path.startsWith(join(MOBILE_ROOT, 'tests') + sep);
        if (
          target.startsWith('@riff/') &&
          !target.startsWith('@riff/lib/') &&
          !target.startsWith('@riff/components/') &&
          !testHelper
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
