/**
 * Offscreen document for on-device Kitten TTS. The MV3 service worker cannot
 * run ONNX Runtime Web (its loader uses dynamic import, disallowed there), so
 * the background routes explicit synthesis requests here. This page shares
 * the extension origin and reads the model bytes stored in IndexedDB by the
 * Settings card; it never persists audio or text.
 */
import { KittenTtsEngineError } from '@/lib/kitten-tts/engine';
import {
  isKittenTtsSynthRequest,
  type KittenTtsSynthResult,
} from '@/lib/kitten-tts/messages';

import { getExtensionKittenTtsEngine } from '@/features/kitten-tts/engine';

chrome.runtime.onMessage.addListener((message: unknown, sender, sendResponse) => {
  if (!isKittenTtsSynthRequest(message) || sender.id !== chrome.runtime.id) {
    return;
  }
  void getExtensionKittenTtsEngine()
    .synthesize(message.text, { voice: message.voice })
    .then(
      (audio) => {
        sendResponse({
          ok: true,
          audioBase64: audio.audioBase64,
          mimeType: audio.mimeType,
        } satisfies KittenTtsSynthResult);
      },
      (error: unknown) => {
        sendResponse({
          ok: false,
          reason:
            error instanceof KittenTtsEngineError &&
            error.kind === 'model-missing'
              ? 'unavailable'
              : 'failed',
        } satisfies KittenTtsSynthResult);
      },
    );
  return true;
});
