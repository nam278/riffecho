import { fileURLToPath } from 'node:url';

import { build } from 'vite';
import { describe, expect, it } from 'vitest';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));

/** Bundle `lib/storage.ts` the way the background worker and content scripts do. */
async function bundleStorage(): Promise<string> {
  const result = await build({
    root: ROOT,
    configFile: false,
    logLevel: 'silent',
    build: {
      write: false,
      minify: false,
      lib: {
        entry: fileURLToPath(new URL('../../lib/storage.ts', import.meta.url)),
        formats: ['es'],
        fileName: 'storage',
      },
    },
  });
  const outputs = (Array.isArray(result) ? result : [result]).flatMap((entry) =>
    'output' in entry ? entry.output : [],
  );
  return outputs
    .map((output) => ('code' in output ? output.code : ''))
    .join('\n');
}

describe('lib/storage bundle', () => {
  it('ships no quyển story text (it runs in the worker and every content script)', async () => {
    const code = await bundleStorage();

    // Sanity: the bundle is storage itself, so an empty/failed build cannot pass.
    expect(code).toContain('game:dictation');
    // Each new quyển must add a sentinel here: a volume name or a story line
    // unique to it (Quyển 3 and Quyển 2 names, and a Quyển 1 ngộ line below).
    expect(code).not.toContain('Truyền Kinh');
    expect(code).not.toContain('Hậu Thỉnh Kinh');
    expect(code).not.toContain('Thử việc nhận 85');
    // Quyển 1 boss taunt in `data.ts`.
    expect(code).not.toContain('Thử việc lương 85');
  }, 60_000);
});
