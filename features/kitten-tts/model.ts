/**
 * Extension host for the shared Kitten TTS model controller. One instance per
 * extension page (side panel / popup); IndexedDB is the shared extension
 * origin so the offscreen synthesis document sees the same bytes.
 */

import {
  KittenTtsModelController,
  createIndexedDbKittenTtsStore,
} from '@/lib/kitten-tts/model';

let controller: KittenTtsModelController | null = null;

export function getKittenTtsModelController(): KittenTtsModelController {
  if (controller === null) {
    controller = new KittenTtsModelController({
      store: createIndexedDbKittenTtsStore(),
    });
  }
  return controller;
}
