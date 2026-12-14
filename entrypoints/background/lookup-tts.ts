/**
 * Background-side lookup pronunciation (v1.30, ticket #109).
 *
 * A page lookup card cannot read the trusted AI key, so the background owns
 * this request for every surface: it checks the global toggle, the Gemini
 * key and the stored voice/model, then returns normalised audio (base64 +
 * mime) over runtime messaging. Failures are fallback reasons, never
 * dispatches to the on-device voice, which stays in the card. The TTS
 * engine is the Gemini preset itself, independent of the provider selected
 * in the AI tab (#232, mirroring the Máy nghe Ưu tiên AI engine).
 */

import { AI_REQUEST_TIMEOUT_MS } from '@/features/ai/constants';
import {
  GEMINI_PROVIDER,
  resolveGeminiTtsModel,
  synthesizeGeminiSpeech,
  type AiFetch,
} from '@/lib/ai';
import { MAX_LOOKUP_LENGTH, type LookupTtsResponse } from '@/lib/lookup';
import {
  getRiffStorage,
  type RiffStorage,
} from '@/lib/storage';

export type LookupTtsStorage = Pick<RiffStorage, 'getIndex' | 'getAiKey'>;

export type LookupTtsDeps = {
  /** Tests inject a fake storage; the worker uses `chrome.storage.local`. */
  storage?: LookupTtsStorage;
  fetchImpl?: AiFetch;
  /** Request budget; lookup never blocks, so this is the fallback boundary. */
  timeoutMs?: number;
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

  if (!settings.aiTtsEnabled) {
    return { ok: false, reason: 'disabled' };
  }
  // Fixed Gemini engine (#232): pronunciation never depends on the
  // provider selected in the AI tab, exactly like Máy nghe Ưu tiên AI.
  const provider = GEMINI_PROVIDER;

  let apiKey: string | null;
  try {
    apiKey = await storage.getAiKey(provider.id);
  } catch {
    return { ok: false, reason: 'failed' };
  }
  if (provider.requiresKey && apiKey === null) {
    return { ok: false, reason: 'not-configured' };
  }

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
    // Missing audio, quota, network, timeout and provider errors all fall back
    // to the on-device voice; the card shows one short hint.
    return { ok: false, reason: 'failed' };
  } finally {
    clearTimeout(timeout);
  }
}
