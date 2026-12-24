/**
 * The share image for mobile (P3 #180, spec §8.8): the drawing is shared with
 * the extension (`components/game/share-canvas.ts`); here it only returns the
 * PNG bytes, and the platform layer writes and shares them.
 */

import { renderDictationGameShareBlob } from '@riff/components/game/share-canvas';

import type { DictationGameShareCardModel } from './share-model';

/**
 * A module-level guard makes a second call throw while one render is in
 * flight, across both entry points (matching the extension's export guard).
 */
export async function renderDictationGameSharePng(
  model: DictationGameShareCardModel,
): Promise<Blob> {
  if (shareRenderInFlight) {
    throw new Error('dictation-game-share: render-in-flight');
  }
  shareRenderInFlight = true;
  try {
    return await renderDictationGameShareBlob(model);
  } finally {
    shareRenderInFlight = false;
  }
}

let shareRenderInFlight = false;
