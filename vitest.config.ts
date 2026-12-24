import { fileURLToPath } from 'node:url';

import { configDefaults, defineConfig } from 'vitest/config';

const root = fileURLToPath(new URL('.', import.meta.url));

export default defineConfig({
  test: {
    pool: 'threads',
    // One worker per test file spikes CPU/heat on a laptop. Cap concurrency;
    // override with VITEST_MAX_WORKERS or --maxWorkers on an idle machine/CI.
    maxWorkers: 5,
    // mobile/ is an independent npm package with its own vitest config and
    // alias; the root suite must not collect it. promo/ is a Rust crate.
    exclude: [...configDefaults.exclude, 'mobile/**', 'promo/**'],
  },
  resolve: {
    alias: {
      '@': root,
      '~': root,
      '@@': root,
      '~~': root,
    },
  },
});
