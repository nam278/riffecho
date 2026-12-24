/**
 * Normalise the learner's OpenAI-compatible base URL (issue #94).
 *
 * The client appends `/chat/completions`, so a pasted full endpoint is reduced
 * to its base. HTTPS is required except for a local server on localhost; the
 * origin becomes the optional host permission requested in Settings.
 */

import type { RiffStorage } from '../storage';
import { MANUAL_AI_PROVIDER } from './providers';

export type ManualEndpointError =
  | 'empty'
  | 'invalid'
  | 'insecure'
  | 'credentials'
  | 'query';

export type ManualEndpoint = {
  /** Normalised base URL without a trailing slash or `/chat/completions`. */
  baseUrl: string;
  /** `scheme://host[:port]`, used for the permission pattern. */
  origin: string;
  /** Chrome match pattern, e.g. `https://api.example.com/*`. */
  permissionPattern: string;
};

export type ManualEndpointResult =
  | { ok: true; endpoint: ManualEndpoint }
  | { ok: false; reason: ManualEndpointError };

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1']);
const CHAT_SUFFIX = '/chat/completions';

export function normalizeManualBaseUrl(raw: string): ManualEndpointResult {
  const value = raw.trim();
  if (value.length === 0) {
    return { ok: false, reason: 'empty' };
  }

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return { ok: false, reason: 'invalid' };
  }

  const localHttp = url.protocol === 'http:' && LOCAL_HOSTS.has(url.hostname);
  if (url.protocol !== 'https:' && !localHttp) {
    return { ok: false, reason: 'insecure' };
  }
  if (url.username.length > 0 || url.password.length > 0) {
    return { ok: false, reason: 'credentials' };
  }
  if (url.search.length > 0 || url.hash.length > 0) {
    return { ok: false, reason: 'query' };
  }

  let path = url.pathname.replace(/\/+$/, '');
  if (path.endsWith(CHAT_SUFFIX)) {
    path = path.slice(0, -CHAT_SUFFIX.length).replace(/\/+$/, '');
  }

  const origin = url.origin;
  return {
    ok: true,
    endpoint: {
      baseUrl: `${origin}${path}`,
      origin,
      // Chrome match patterns do not take a port; the hostname pattern covers
      // every port on that host, including the local server's 1234/8080.
      permissionPattern: `${url.protocol}//${url.hostname}/*`,
    },
  };
}

/**
 * Stores a normalised endpoint; true when it is not the stored one. The old key
 * goes first: if the next write fails the key is gone, but no reader can ever
 * pair it with the new host. Storage is compared, not a surface's state, since
 * another surface may have saved a newer endpoint.
 */
export async function storeManualBaseUrl(
  storage: Pick<RiffStorage, 'getIndex' | 'setAiKey' | 'updateSettings'>,
  baseUrl: string,
): Promise<boolean> {
  const { settings } = await storage.getIndex();
  const changed = settings.aiManualBaseUrl !== baseUrl;
  if (changed) {
    await storage.setAiKey(MANUAL_AI_PROVIDER.id, null);
  }
  await storage.updateSettings({ aiManualBaseUrl: baseUrl });
  return changed;
}
