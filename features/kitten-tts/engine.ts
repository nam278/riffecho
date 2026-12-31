/** Offscreen-document Kitten TTS engine wired to the bundled extension assets. */
import {
  KittenTtsEngine,
  type KittenTtsModule,
} from '@/lib/kitten-tts/engine';
import { createIndexedDbKittenTtsStore } from '@/lib/kitten-tts/model';

let engine: KittenTtsEngine | null = null;

export function getExtensionKittenTtsEngine(): KittenTtsEngine {
  if (engine === null) {
    const assetBase = chrome.runtime.getURL('kitten-tts/');
    engine = new KittenTtsEngine({
      store: createIndexedDbKittenTtsStore(),
      assetBase,
      loadLibrary: () =>
        import(/* @vite-ignore */ `${assetBase}vendor/index.js`) as Promise<KittenTtsModule>,
    });
  }
  return engine;
}
