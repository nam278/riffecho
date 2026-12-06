/**
 * Lookup speaker transport (v1.30, ticket #109).
 *
 * The card cannot read the trusted AI key or call the provider under a strict
 * page CSP. It sends only the asked-to-hear text over runtime messaging; the
 * background decides whether Google TTS is allowed and returns audio or a
 * fallback reason.
 */

import {
  isLookupTtsResponse,
  type LookupTtsRequest,
  type LookupTtsResponse,
} from '@/lib/lookup';

export async function requestLookupTts(
  text: string,
): Promise<LookupTtsResponse> {
  if (
    typeof chrome === 'undefined' ||
    chrome.runtime?.sendMessage === undefined
  ) {
    return { ok: false, reason: 'failed' };
  }
  const request: LookupTtsRequest = { type: 'LOOKUP_TTS', text };
  try {
    const response: unknown = await chrome.runtime.sendMessage(request);
    return isLookupTtsResponse(response)
      ? response
      : { ok: false, reason: 'failed' };
  } catch {
    return { ok: false, reason: 'failed' };
  }
}
