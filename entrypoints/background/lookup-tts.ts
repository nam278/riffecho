/**
 * Background-side lookup pronunciation (v1.30, ticket #109; Kitten TTS
 * on-device fallback 2027-01-01).
 *
 * A page lookup card cannot read the trusted AI key, so the background owns
 * this request for every surface: it checks the global Google TTS toggle,
 * the Gemini key and the stored voice/model, then returns normalised audio
 * (base64 + mime) over runtime messaging. Priority per speaker press:
 *   1. Gemini TTS while Settings.aiTtsEnabled is on (key + provider success);
 *   2. local Kitten TTS when its model is downloaded in IndexedDB;
 *   3. failure reason -> the card's OS voice fallback.
 * With the AI toggle off there is zero network/key work. Local synthesis
 * runs in the offscreen document because MV3 service workers cannot load
 * ONNX Runtime Web; it never sends text anywhere.
 */

import { AI_REQUEST_TIMEOUT_MS } from '@/features/ai/constants';
import { lookupTtsFallbackHint } from '@/features/lookup/copy';
import {
  GEMINI_PROVIDER,
  resolveGeminiTtsModel,
  synthesizeGeminiSpeech,
  type AiFetch,
} from '@/lib/ai';
import { resolveKittenTtsVoice } from '@/lib/kitten-tts/core';
import type { KittenTtsLocalTts } from '@/lib/kitten-tts/messages';
import {
  MAX_LOOKUP_LENGTH,
  type LookupTtsFailureReason,
  type LookupTtsResponse,
} from '@/lib/lookup';
import {
  getRiffStorage,
  type RiffStorage,
} from '@/lib/storage';

import { extensionLocalTts } from './kitten-tts';

export type LookupTtsStorage = Pick<RiffStorage, 'getIndex' | 'getAiKey'>;

export type LookupTtsDeps = {
  /** Tests inject a fake storage; the worker uses `chrome.storage.local`. */
  storage?: LookupTtsStorage;
  fetchImpl?: AiFetch;
  /** Request budget; lookup never blocks, so this is the fallback boundary. */
  timeoutMs?: number;
  /** Tests inject a fake local engine; production uses the offscreen doc. */
  localTts?: KittenTtsLocalTts;
};

export async function synthesizeLookupTts(
  rawText: string,
  deps: LookupTtsDeps = {},
): Promise<LookupTtsResponse> {
  const text = rawText.trim().slice(0, MAX_LOOKUP_LENGTH);
  if (text.length === 0) {
    return { ok: false, reason: 'failed' };
  }

  const storage = deps.storage ?? getRiffStorage();
  let settings;
  try {
    settings = (await storage.getIndex()).settings;
  } catch {
    return { ok: false, reason: 'failed' };
  }

  let aiFailure: LookupTtsFailureReason | null = null;

  if (settings.aiTtsEnabled) {
    // Fixed Gemini engine (#232): pronunciation never depends on the
    // provider selected in the AI tab, exactly like Máy nghe Ưu tiên AI.
    const provider = GEMINI_PROVIDER;

    let apiKey: string | null = null;
    try {
      apiKey = await storage.getAiKey(provider.id);
    } catch {
      aiFailure = 'failed';
    }
    if (aiFailure === null && provider.requiresKey && apiKey === null) {
      aiFailure = 'not-configured';
    }
    if (aiFailure === null) {
      const controller = new AbortController();
      const timeout = setTimeout(
        () => controller.abort(),
        deps.timeoutMs ?? AI_REQUEST_TIMEOUT_MS,
      );
      try {
        const audio = await synthesizeGeminiSpeech(
          provider,
          {
            apiKey: apiKey ?? '',
            text,
            voice: settings.aiTtsVoice,
            model: resolveGeminiTtsModel(settings.aiTtsModel),
            signal: controller.signal,
          },
          deps.fetchImpl,
        );
        return {
          ok: true,
          audioBase64: audio.audioBase64,
          mimeType: audio.mimeType,
        };
      } catch {
        // Missing audio, quota, network, timeout and provider errors all fall
        // through to the downloaded local voice / OS fallback.
        aiFailure = 'failed';
      } finally {
        clearTimeout(timeout);
      }
    }
  }

  const local = await (deps.localTts ?? extensionLocalTts)
    .synthesize(text, { voice: resolveKittenTtsVoice(settings.kittenTtsVoice) })
    .catch(
      (): Awaited<ReturnType<KittenTtsLocalTts['synthesize']>> => ({
        ok: false,
        reason: 'failed',
      }),
    );
  if (local.ok) {
    const hint =
      aiFailure === null ? null : lookupTtsFallbackHint(aiFailure);
    return hint === null
      ? {
          ok: true,
          audioBase64: local.audioBase64,
          mimeType: local.mimeType,
          engine: 'kitten',
        }
      : {
          ok: true,
          audioBase64: local.audioBase64,
          mimeType: local.mimeType,
          engine: 'kitten',
          hint,
        };
  }
  if (local.reason === 'failed') {
    return { ok: false, reason: 'local-failed' };
  }
  return { ok: false, reason: aiFailure ?? 'disabled' };
}
