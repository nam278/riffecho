/** Mobile host for the shared Kitten TTS model controller (IndexedDB only). */
import {
  KittenTtsModelController,
  createIndexedDbKittenTtsStore,
} from '@riff/lib/kitten-tts/model';

let controller: KittenTtsModelController | null = null;

export function getKittenTtsModelController(): KittenTtsModelController {
  if (controller === null) {
    controller = new KittenTtsModelController({
      store: createIndexedDbKittenTtsStore(),
    });
  }
  return controller;
}
