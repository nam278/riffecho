import { defineConfig } from 'wxt';
import tailwindcss from '@tailwindcss/vite';

// See https://wxt.dev/api/reference/wxt/interfaces/inlineconfig.html
export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  vite: () => ({
    plugins: [tailwindcss()],
    // promo/ is a Rust crate with a multi-GB target/; `pnpm dev` must not watch it.
    server: { watch: { ignored: ['**/promo/**'] } },
  }),
  manifest: {
    name: 'RiffEcho — Luyện nói tiếng Anh cho người Việt',
    short_name: 'RiffEcho',
    description:
      'Luyện nói tiếng Anh với video YouTube: riff ngắn, phụ đề song ngữ, nghe chép, tra từ và hỏi AI.',
    permissions: ['storage', 'sidePanel', 'offscreen'],
    host_permissions: [
      'https://www.youtube.com/*',
      'https://api.dictionaryapi.dev/*',
      // AI adapter: model catalog, usage and OpenAI-compatible chat.
      'https://opencode.ai/*',
      // Google AI Studio preset (OpenAI-compatible surface).
      'https://generativelanguage.googleapis.com/*',
      // Online external-subtitle search/download (only on a tap): SubDL,
      // OpenSubtitles official, MySubs keyless, and the OpenSubtitles v3
      // Stremio addon + Cinemeta + its subtitle download shards (*.strem.io).
      'https://api.subdl.com/*',
      'https://dl.subdl.com/*',
      'https://*.opensubtitles.com/*',
      'https://mysubs.org/*',
      'https://opensubtitles-v3.strem.io/*',
      'https://v3-cinemeta.strem.io/*',
      'https://*.strem.io/*',
    ],
    // The manual AI provider asks for one origin at a time when the learner
    // saves its base URL; nothing is granted until that gesture.
    optional_host_permissions: [
      'https://*/*',
      'http://localhost/*',
      'http://127.0.0.1/*',
    ],
    action: {
      default_title: 'Mở RiffEcho',
    },
    // TinyASR (opt-in on-device Máy nghe) and Kitten TTS (opt-in on-device
    // pronunciation) compile bundled WebAssembly in extension pages/workers;
    // scripts themselves stay self-only.
    content_security_policy: {
      extension_pages:
        "script-src 'self' 'wasm-unsafe-eval'; object-src 'self'",
    },
    // The in-page host embeds the existing side panel app from a YouTube
    // content script. Keep the exposure scoped to YouTube (the host itself
    // only mounts on `/watch`); the iframe is cross-origin, so the page cannot
    // read the panel's extension storage.
    web_accessible_resources: [
      {
        resources: ['sidepanel.html'],
        matches: ['https://www.youtube.com/*'],
      },
    ],
  },
});
