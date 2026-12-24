/** Saving the endpoint of the OpenAI-compatible provider in the extension. */

import { normalizeManualBaseUrl, storeManualBaseUrl } from '@/lib/ai';
import { getRiffStorage } from '@/lib/storage';

import type { ManualEndpointSaveError } from './copy';

export type ManualEndpointSaveResult =
  /** `changed`: the key of the old endpoint was dropped with it. */
  | { ok: true; baseUrl: string; changed: boolean }
  | { ok: false; reason: ManualEndpointSaveError };

/** Call it in the click: Chrome asks for the origin only during a gesture. */
export async function saveManualEndpoint(
  raw: string,
): Promise<ManualEndpointSaveResult> {
  const normalized = normalizeManualBaseUrl(raw);
  if (!normalized.ok) return normalized;
  const { baseUrl, permissionPattern } = normalized.endpoint;
  try {
    const granted = await chrome.permissions.request({
      origins: [permissionPattern],
    });
    if (!granted) return { ok: false, reason: 'permission' };
    const changed = await storeManualBaseUrl(getRiffStorage(), baseUrl);
    return { ok: true, baseUrl, changed };
  } catch {
    return { ok: false, reason: 'failed' };
  }
}
