/**
 * Live Luyện transcription transport (v1.30, ticket #112).
 *
 * The panel asks the background for a short-lived Gemini token; it never reads
 * the AI key. The audio itself streams directly from this page to Gemini over
 * the constrained WebSocket, so only the token and its resolved model id travel
 * over runtime messaging.
 */

import {
  isLiveTranscribeTokenResponse,
  type LiveTranscribeTokenRequest,
  type LiveTranscribeTokenResponse,
} from '@/lib/live-transcribe';

/** Shown when the Gemini opt-in is no longer active for this take. */
export const LIVE_TRANSCRIPT_UNSUPPORTED_COPY =
  'Ưu tiên AI chưa bật hoặc Google Gemini không khả dụng; bản ghi vẫn nằm trên máy.';

export async function requestLiveTranscribeToken(): Promise<LiveTranscribeTokenResponse> {
  if (
    typeof chrome === 'undefined' ||
    chrome.runtime?.sendMessage === undefined
  ) {
    return { ok: false, reason: 'failed' };
  }

  const request: LiveTranscribeTokenRequest = {
    type: 'LIVE_TRANSCRIBE_TOKEN',
  };
  try {
    const response: unknown = await chrome.runtime.sendMessage(request);
    return isLiveTranscribeTokenResponse(response)
      ? response
      : { ok: false, reason: 'failed' };
  } catch {
    return { ok: false, reason: 'failed' };
  }
}
