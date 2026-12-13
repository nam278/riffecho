/**
 * Native share for the game share card (P3 #180, mobile spec §8.8):
 * PNG blob → base64 → `Filesystem.writeFile` into Cache → `Share.share`
 * with the file URI. Fallback: Web Share `navigator.share({ files })`
 * when available (desktop/dev). Everything stays local — no URL, no
 * upload. Cancelling the sheet is a normal outcome, never an error.
 */
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

import { bytesToBase64 } from '@riff/lib/base64';

import { renderDictationGameSharePng } from '@/game/share-canvas';
import type { DictationGameShareCardModel } from '@/game/share-model';

export type ShareCardOutcome = 'shared' | 'cancelled' | 'failed' | 'busy';

let shareInFlight = false;

function isCancelError(error: unknown): boolean {
  const message =
    error instanceof Error ? error.message : String(error ?? '');
  return /cancel/i.test(message);
}

/**
 * Render one card and open the native share sheet with the PNG attached.
 * A second call while one is in flight returns `busy` (the canvas module
 * guards renders the same way, across entry points).
 */
export async function shareDictationGameCard(
  model: DictationGameShareCardModel,
): Promise<ShareCardOutcome> {
  if (shareInFlight) {
    return 'busy';
  }
  shareInFlight = true;
  let blob: Blob | null = null;
  // Once the native sheet has been requested, a non-cancel rejection must
  // NOT fall through to Web Share — that would stack a second sheet over
  // the failed one (#180 review). The fallback only covers failures
  // before the sheet (render/write/plugin unavailable).
  let sheetRequested = false;
  try {
    blob = await renderDictationGameSharePng(model);
    const base64 = bytesToBase64(new Uint8Array(await blob.arrayBuffer()));
    const written = await Filesystem.writeFile({
      path: model.filename,
      data: base64,
      directory: Directory.Cache,
    });
    sheetRequested = true;
    await Share.share({
      title: model.title,
      files: [written.uri],
      dialogTitle: model.title,
    });
    return 'shared';
  } catch (error) {
    if (isCancelError(error)) {
      return 'cancelled';
    }
    if (sheetRequested) {
      return 'failed';
    }
    // Web Share fallback (dev/desktop Chromium): same blob, no plugin.
    try {
      const file =
        blob === null
          ? null
          : new File([blob], model.filename, { type: 'image/png' });
      if (
        file !== null &&
        typeof navigator !== 'undefined' &&
        typeof navigator.share === 'function' &&
        typeof navigator.canShare === 'function' &&
        navigator.canShare({ files: [file] })
      ) {
        await navigator.share({ files: [file], title: model.title });
        return 'shared';
      }
    } catch (fallbackError) {
      if (
        fallbackError instanceof DOMException &&
        fallbackError.name === 'AbortError'
      ) {
        return 'cancelled';
      }
    }
    return 'failed';
  } finally {
    shareInFlight = false;
  }
}
