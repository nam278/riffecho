/**
 * The InnerTube WEB calls behind Home's YouTube search, channel view and
 * playlist view (mobile spec §6.2): one POST with a timeout over the native HTTP bridge
 * (plain WebView fetch is CORS-blocked against youtube.com), sent once more
 * when it stalls (`hedge`), plus the small readers shared by the reply
 * parsers. Replies are session memory only.
 */
import { hedged } from '@/platform/hedge';
import { nativeFetch } from '@/platform/native-http';

const API = 'https://www.youtube.com/youtubei/v1';
const KEY = 'AIzaSyAO_FJ2SlqU8Q4STEHLGCilw_Y9_11qcW8';
/** CapacitorHttp has no timeout of its own: a stalled request never settles. */
const REQUEST_TIMEOUT_MS = 12_000;
// Web client version observed on youtube.com (2026-12-10). If YouTube ever
// rejects it, bump to the current `clientVersion` shipped in the page.
const CLIENT_VERSION = '2.20261210.10.00';

export type YoutubeRequestOptions = {
  fetchImpl?: typeof fetch;
  /** Cancels the request; every request also gives up after 12 s. */
  signal?: AbortSignal;
};

export class InnerTubeHttpError extends Error {
  constructor(readonly status: number) {
    super(`YouTube request failed (HTTP ${status})`);
  }
}

/** POST one InnerTube WEB request and return its parsed reply. */
export async function postInnerTube(
  endpoint: 'search' | 'browse' | 'navigation/resolve_url',
  body: Record<string, unknown>,
  options: YoutubeRequestOptions,
): Promise<unknown> {
  const fetchImpl = options.fetchImpl ?? nativeFetch;
  const abort = new AbortController();
  const cancel = () => abort.abort();
  if (options.signal?.aborted) cancel();
  options.signal?.addEventListener('abort', cancel, { once: true });
  const timer = setTimeout(cancel, REQUEST_TIMEOUT_MS);
  const request = {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      context: {
        client: {
          hl: 'en',
          gl: 'US',
          clientName: 'WEB',
          clientVersion: CLIENT_VERSION,
          platform: 'DESKTOP',
        },
      },
      ...body,
    }),
  };
  try {
    const reply = await hedged(async (signal) => {
      const response = await fetchImpl(
        `${API}/${endpoint}?key=${KEY}&prettyPrint=false`,
        { ...request, signal },
      );
      // An HTTP error is YouTube's answer; a cut body is not one.
      return response.ok
        ? { status: response.status, data: (await response.json()) as unknown }
        : { status: response.status, data: null };
    }, abort.signal);
    if (reply.status < 200 || reply.status > 299) {
      throw new InnerTubeHttpError(reply.status);
    }
    return reply.data;
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener('abort', cancel);
  }
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export function isVideoId(value: unknown): value is string {
  return typeof value === 'string' && /^[\w-]{11}$/.test(value);
}

export function isChannelId(value: unknown): value is string {
  return typeof value === 'string' && /^UC[\w-]{22}$/.test(value);
}

/** Why a list cannot be opened: it needs a login, or it is a mix. */
export type ClosedPlaylist = 'login' | 'mix';

/**
 * Watch later, Liked videos and Liked music need a login; `RD…` ids are
 * mixes, which are not asked for.
 */
export function closedPlaylist(id: string): ClosedPlaylist | null {
  if (id === 'WL' || id === 'LL' || id === 'LM') return 'login';
  return id.startsWith('RD') ? 'mix' : null;
}

/** A playlist this app can ask for: YouTube's characters, a sane length. */
export function isPlaylistId(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    /^[\w-]{12,64}$/.test(value) &&
    closedPlaylist(value) === null
  );
}

/** Text in any of the shapes replies use: `simpleText`, `runs`, `content`. */
export function textOf(value: unknown): string {
  if (!isRecord(value)) return '';
  if (typeof value.simpleText === 'string') return value.simpleText;
  if (typeof value.content === 'string') return value.content;
  if (!Array.isArray(value.runs)) return '';
  return value.runs
    .map((run) => (isRecord(run) && typeof run.text === 'string' ? run.text : ''))
    .join('');
}

/** The last (biggest) image of a thumbnail list, as an https URL. */
export function imageUrl(list: unknown): string {
  if (!Array.isArray(list)) return '';
  const urls = list
    .map((image) =>
      isRecord(image) && typeof image.url === 'string' ? image.url : '',
    )
    .map((url) => (url.startsWith('//') ? `https:${url}` : url))
    .filter((url) => url.startsWith('https://'));
  return urls[urls.length - 1] ?? '';
}

/** Every object stored under `key`, anywhere in the reply, in reply order. */
export function findAll(
  value: unknown,
  key: string,
): Record<string, unknown>[] {
  const found: Record<string, unknown>[] = [];
  const visit = (node: unknown): void => {
    if (Array.isArray(node)) {
      for (const child of node) visit(child);
      return;
    }
    if (!isRecord(node)) return;
    const hit = node[key];
    if (isRecord(hit)) found.push(hit);
    for (const child of Object.values(node)) visit(child);
  };
  visit(value);
  return found;
}
