/**
 * Background-side ephemeral token for live Luyện transcription (v1.30,
 * ticket #112).
 *
 * The panel must never hold or place the Gemini API key in a WebSocket URL.
 * This module reads the stored provider/key, checks the live capability and
 * mints a short-lived token through the existing Gemini HTTPS host. The
 * provisioning request carries only account/model config: no learner audio,
 * no transcript, no key in the response. Nothing is persisted.
 */

import { AI_REQUEST_TIMEOUT_MS } from '@/features/ai/constants';
import {
  providerSupportsLiveTranscription,
  requestAiJson,
  type AiFetch,
} from '@/lib/ai';
import {
  buildLiveTranscribeTokenRequest,
  parseLiveTranscribeToken,
  resolveLiveTranscriptionModel,
  resolveLiveTranscriptionProvider,
  type LiveTranscribeTokenResponse,
} from '@/lib/live-transcribe';
import {
  getRiffStorage,
  type RiffStorage,
} from '@/lib/storage';

export type LiveTranscribeStorage = Pick<
  RiffStorage,
  'getIndex' | 'getAiKey'
>;

export type LiveTranscribeTokenDeps = {
  /** Tests inject fake storage; the worker uses `chrome.storage.local`. */
  storage?: LiveTranscribeStorage;
  fetchImpl?: AiFetch;
  timeoutMs?: number;
  /** Tests freeze the token expiry window. */
  now?: Date;
};

export async function mintLiveTranscribeToken(
  deps: LiveTranscribeTokenDeps = {},
): Promise<LiveTranscribeTokenResponse> {
  const storage = deps.storage ?? getRiffStorage();

  let settings;
  try {
    settings = (await storage.getIndex()).settings;
  } catch {
    return { ok: false, reason: 'failed' };
  }

  const provider = resolveLiveTranscriptionProvider(settings);
  if (!providerSupportsLiveTranscription(provider)) {
    return { ok: false, reason: 'unsupported' };
  }

  let apiKey: string | null;
  try {
    // The live choice may differ from the main provider; only the resolved
    // provider's existing key is read, so there is no second key store.
    apiKey = await storage.getAiKey(provider.id);
  } catch {
    return { ok: false, reason: 'failed' };
  }
  if (provider.requiresKey && apiKey === null) {
    return { ok: false, reason: 'key-missing' };
  }

  const modelId = resolveLiveTranscriptionModel(settings.aiLiveModel);
  const request = buildLiveTranscribeTokenRequest(
    deps.now ?? new Date(),
    modelId,
  );
  const controller = new AbortController();
  const timeout = setTimeout(
    () => controller.abort(),
    deps.timeoutMs ?? AI_REQUEST_TIMEOUT_MS,
  );

  try {
    const payload = await requestAiJson(
      deps.fetchImpl ?? fetch,
      request.url,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          // Only header use: never put the key in the URL or response.
          'x-goog-api-key': apiKey ?? '',
        },
        body: JSON.stringify(request.body),
      },
      controller.signal,
    );
    const token = parseLiveTranscribeToken(payload);
    return token === null
      ? { ok: false, reason: 'failed' }
      : { ok: true, token, modelId };
  } catch {
    // Timeouts, HTTP errors, network failures and a malformed response all map
    // to one short fallback; the local recording is never involved.
    return { ok: false, reason: 'failed' };
  } finally {
    clearTimeout(timeout);
  }
}
