import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    // The Player's flows run long on a busy machine.
    testTimeout: 20_000,
  },
  resolve: {
    alias: {
      // Mirror vite.config.ts so tests resolve the shared extension
      // components (`@/components/...` inside them) the same way.
      '@/components': fileURLToPath(new URL('../components', import.meta.url)),
      '@/lib': fileURLToPath(new URL('../lib', import.meta.url)),
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      '@riff/components': fileURLToPath(
        new URL('../components', import.meta.url),
      ),
      '@riff/lib': fileURLToPath(new URL('../lib', import.meta.url)),
      // Test helpers both apps share; tests only, so vite.config.ts has none.
      '@riff/tests-support': fileURLToPath(
        new URL('../tests/support', import.meta.url),
      ),
    },
    dedupe: [
      'react',
      'react-dom',
      'scheduler',
      '@base-ui/react',
      'class-variance-authority',
      'cn',
      'lucide-react',
      'zod',
      '@tanstack/react-virtual',
      '@tanstack/virtual-core',
    ],
  },
});
