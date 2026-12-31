/**
 * Background client for the offscreen Kitten TTS document. Only opens the
 * document when the model is already stored locally and the learner has
 * pressed a speaker; synthesis itself is local, with no network calls.
 */
import {
  KITTEN_TTS_SYNTHESIZE,
  isKittenTtsSynthResult,
  type KittenTtsLocalTts,
  type KittenTtsSynthResult,
} from '@/lib/kitten-tts/messages';
import { createIndexedDbKittenTtsStore } from '@/lib/kitten-tts/model';

let creating: Promise<void> | null = null;

async function ensureOffscreenDocument(): Promise<void> {
  if (creating !== null) {
    return creating;
  }
  creating = (async () => {
    if (typeof chrome === 'undefined' || chrome.offscreen === undefined) {
      throw new Error('offscreen unavailable');
    }
    const existing = await chrome.runtime
      .getContexts?.({ contextTypes: ['OFFSCREEN_DOCUMENT'] })
      .catch(() => []);
    if (existing !== undefined && existing.length > 0) {
      return;
    }
    try {
      await chrome.offscreen.createDocument({
        url: 'offscreen.html',
        reasons: ['WORKERS'],
        justification: 'Run on-device Kitten TTS synthesis',
      });
    } catch (error) {
      if (!String(error).includes('single offscreen')) {
        throw error;
      }
    }
  })();
  try {
    await creating;
  } finally {
    creating = null;
  }
}

export async function synthesizeExtensionLocalTts(
  text: string,
  options: { voice?: string } = {},
): Promise<KittenTtsSynthResult> {
  try {
    const ready = await createIndexedDbKittenTtsStore().has();
    if (!ready) {
      return { ok: false, reason: 'unavailable' };
    }
  } catch {
    return { ok: false, reason: 'unavailable' };
  }
  try {
    await ensureOffscreenDocument();
    const response: unknown = await chrome.runtime.sendMessage({
      type: KITTEN_TTS_SYNTHESIZE,
      text,
      ...(options.voice === undefined ? {} : { voice: options.voice }),
    });
    return isKittenTtsSynthResult(response)
      ? response
      : { ok: false, reason: 'failed' };
  } catch {
    return { ok: false, reason: 'failed' };
  }
}

export const extensionLocalTts: KittenTtsLocalTts = {
  synthesize: synthesizeExtensionLocalTts,
};
