/**
 * Mobile on-device Kitten TTS engine wired to the bundled loopback assets and
 * the IndexedDB model store. `mobileLocalTts` is the local fallback seam used
 * by the shared lookup speaker after Gemini is unavailable/failed and before
 * the OS voice.
 */
import {
  KittenTtsEngine,
  KittenTtsEngineError,
  type KittenTtsModule,
} from '@riff/lib/kitten-tts/engine';
import type { KittenTtsLocalTts } from '@riff/lib/kitten-tts/messages';
import { createIndexedDbKittenTtsStore } from '@riff/lib/kitten-tts/model';

let engine: KittenTtsEngine | null = null;

function assetBase(): string {
  return new URL('/kitten-tts/', window.location.origin).href;
}

export function getMobileKittenTtsEngine(): KittenTtsEngine {
  if (engine === null) {
    const base = assetBase();
    engine = new KittenTtsEngine({
      store: createIndexedDbKittenTtsStore(),
      assetBase: base,
      loadLibrary: () =>
        import(/* @vite-ignore */ `${base}vendor/index.js`) as Promise<KittenTtsModule>,
    });
  }
  return engine;
}

export const mobileLocalTts: KittenTtsLocalTts = {
  async synthesize(text, options) {
    try {
      const audio = await getMobileKittenTtsEngine().synthesize(text, options);
      return {
        ok: true,
        audioBase64: audio.audioBase64,
        mimeType: audio.mimeType,
      };
    } catch (error) {
      if (error instanceof KittenTtsEngineError && error.kind === 'model-missing') {
        return { ok: false, reason: 'unavailable' };
      }
      return { ok: false, reason: 'failed' };
    }
  },
};
