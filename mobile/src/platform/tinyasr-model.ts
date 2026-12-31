/**
 * Mobile host for the shared TinyASR model controller (download once on
 * explicit action, cached in IndexedDB, removed on request). No Chrome API
 * and no permission prompt: the WebView fetches the pinned GitHub raw files
 * (CORS `*`) only while the learner has asked for the model.
 */
import {
  TinyasrModelController,
  createIndexedDbTinyasrStore,
} from '@riff/lib/tinyasr/model';

let controller: TinyasrModelController | null = null;

export function getTinyasrModelController(): TinyasrModelController {
  if (controller === null) {
    controller = new TinyasrModelController({
      store: createIndexedDbTinyasrStore(),
    });
  }
  return controller;
}
