import { fileURLToPath, URL } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      // Specific prefixes first: the extension's `components/` import
      // `@/components/...` and `@/lib/...`, which must land on the repo
      // root, not on mobile/src. Mobile code itself imports the shared
      // leaves as `@riff/components/...` / `@riff/lib/...`.
      '@/components': fileURLToPath(new URL('../components', import.meta.url)),
      '@/lib': fileURLToPath(new URL('../lib', import.meta.url)),
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      '@riff/components': fileURLToPath(
        new URL('../components', import.meta.url),
      ),
      '@riff/lib': fileURLToPath(new URL('../lib', import.meta.url)),
    },
    // Shared extension components live at the repo root, so their bare
    // imports (`react`, `@base-ui/react`, …) would otherwise resolve to
    // the ROOT node_modules — a second React copy whose hooks dispatcher
    // disagrees with mobile's renderer (blank screen, verified on
    // simulator). Force one copy of each shared package: mobile's.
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
