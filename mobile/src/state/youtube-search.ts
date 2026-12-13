/**
 * YouTube search for Home (#209, owner-directed deviation from spec §6.2's
 * "no feed/no suggestions"): POST the InnerTube `search` endpoint over the
 * native HTTP bridge (plain WebView fetch is CORS-blocked against
 * youtube.com) and walk the reply for `videoRenderer` rows only — shorts,
 * channels and playlists never become cards. Results are session memory
 * only: nothing here reads or writes storage, and the query text is the
 * one new outbound text path (disclosed in mobile-spec/README).
 *
 * Tapping a result reuses the paste-link flow (`prepareUrlOpen`), so a
 * video without English captions fails there exactly like a pasted link.
 */
import { nativeFetch } from '@/platform/native-http';

export type YoutubeSearchItem = {
  videoId: string;
  title: string;
  channel: string;
  durationText?: string;
  viewCountText?: string;
  thumbnailUrl: string;
};

const SEARCH_URL =
  'https://www.youtube.com/youtubei/v1/search?key=AIzaSyAO_FJ2SlqU8Q4STEHLGCilw_Y9_11qcW8&prettyPrint=false';
// Web client version observed on youtube.com (2026-12-10). If YouTube ever
// rejects it, bump to the current `clientVersion` shipped in the page.
const CLIENT_VERSION = '2.20261210.10.00';
const MAX_RESULTS = 20;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function runsText(value: unknown): string {
  if (!isRecord(value) || !Array.isArray(value.runs)) return '';
  return value.runs
    .map((run) => (isRecord(run) && typeof run.text === 'string' ? run.text : ''))
    .join('');
}

function simpleText(value: unknown): string | undefined {
  return isRecord(value) && typeof value.simpleText === 'string'
    ? value.simpleText
    : undefined;
}

function biggestThumbnail(value: unknown): string {
  if (!isRecord(value) || !Array.isArray(value.thumbnails)) return '';
  const urls = value.thumbnails
    .map((thumb) =>
      isRecord(thumb) && typeof thumb.url === 'string' ? thumb.url : '',
    )
    .filter((url) => url !== '');
  return urls[urls.length - 1] ?? '';
}

function toItem(renderer: Record<string, unknown>): YoutubeSearchItem | null {
  if (typeof renderer.videoId !== 'string' || renderer.videoId === '') {
    return null;
  }
  const title = runsText(renderer.title);
  if (title === '') return null;
  return {
    videoId: renderer.videoId,
    title,
    channel: runsText(renderer.ownerText),
    durationText: simpleText(renderer.lengthText),
    viewCountText: simpleText(renderer.viewCountText),
    thumbnailUrl: biggestThumbnail(renderer.thumbnail),
  };
}

/** Pure walk over an unknown InnerTube reply; tolerant of any shape. */
export function parseYoutubeSearchResponse(value: unknown): YoutubeSearchItem[] {
  const items: YoutubeSearchItem[] = [];
  const seen = new Set<string>();
  const visit = (node: unknown): void => {
    if (items.length >= MAX_RESULTS) return;
    if (Array.isArray(node)) {
      for (const child of node) visit(child);
      return;
    }
    if (!isRecord(node)) return;
    const renderer = node.videoRenderer;
    if (isRecord(renderer)) {
      const item = toItem(renderer);
      if (item !== null && !seen.has(item.videoId)) {
        seen.add(item.videoId);
        items.push(item);
      }
    }
    for (const child of Object.values(node)) visit(child);
  };
  visit(value);
  return items;
}

export async function searchYouTubeVideos(
  query: string,
  options: { fetchImpl?: typeof fetch; signal?: AbortSignal } = {},
): Promise<YoutubeSearchItem[]> {
  const trimmed = query.trim();
  if (trimmed === '') return [];
  const fetchImpl = options.fetchImpl ?? nativeFetch;
  const response = await fetchImpl(SEARCH_URL, {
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
      query: trimmed,
    }),
    ...(options.signal ? { signal: options.signal } : {}),
  });
  if (!response.ok) {
    throw new Error(`YouTube search failed (HTTP ${response.status})`);
  }
  return parseYoutubeSearchResponse(await response.json());
}
