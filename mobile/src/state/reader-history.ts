/**
 * Local reading history for Trình duyệt dịch (#224, mobile spec
 * §6.10): every article opened successfully on the original page —
 * from Google tap-through, a preset tap-through, a pasted address or
 * a reopen from this history — is recorded once as
 * `{ title, url, source (hostname), openedAt }`, newest first, capped
 * at 30. Google search-results pages and the exact preset homepages
 * are not articles and never record; tapping through from either to
 * an article records that article. No article text or translation is
 * ever stored — metadata only.
 *
 * Persistence follows the mobile raw-key pattern (dictation sessions,
 * VI cache): one strict document under `mobile:reader-history` in the
 * shared storage area, with the area injected so this module stays
 * pure and unit-testable without IndexedDB. Validation is
 * all-or-nothing like the game profile in `lib/storage.ts`: corrupt
 * JSON, wrong version, extra/missing fields, duplicate URLs,
 * out-of-order timestamps or over-cap lists all read as empty.
 */
import type { StorageAreaLike } from '@riff/lib/storage';

import { READER_PRESETS } from '@/state/reader-presets';
import { isGoogleSearchPageUrl } from '@/state/reader-url';

/** The slice of the storage area this module needs (type-only seam). */
export type ReadingHistoryStore = Pick<StorageAreaLike, 'get' | 'set' | 'remove'>;

export const READING_HISTORY_KEY = 'mobile:reader-history';
export const READING_HISTORY_VERSION = 1;
/** Cap on stored entries; the oldest is evicted past it (#224). */
export const MAX_READING_HISTORY_ENTRIES = 30;

export type ReadingHistoryEntry = {
  title: string;
  url: string;
  source: string;
  openedAt: number;
};

const PRESET_HREFS: ReadonlySet<string> = new Set(
  READER_PRESETS.map((preset) => {
    try {
      return new URL(preset.url).href;
    } catch {
      return preset.url;
    }
  }),
);

function parseHttpUrl(value: string): URL | null {
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
  return parsed;
}

/**
 * Whether a loaded URL is exactly one of the fixed preset homepages
 * (#219 destinations, compared by normalized href so a missing
 * trailing slash still matches): a preset homepage itself is not an
 * article and never enters history, while any deeper URL does.
 */
export function isPresetHomepageUrl(url: string): boolean {
  const parsed = parseHttpUrl(url);
  return parsed !== null && PRESET_HREFS.has(parsed.href);
}

/**
 * Build the history entry for one successful page load, or null when
 * the page is not a recordable article: Google search results, exact
 * preset homepages, and non-http(s)/unparseable URLs are excluded.
 * The title is trimmed; an empty one falls back to the hostname (the
 * same display fallback the Article header uses). `source` is the
 * hostname of the final URL.
 */
export function buildReadingHistoryEntry(input: {
  url: string;
  title: string;
  now: number;
}): ReadingHistoryEntry | null {
  const parsed = parseHttpUrl(input.url);
  if (parsed === null) return null;
  if (isGoogleSearchPageUrl(parsed.href)) return null;
  if (PRESET_HREFS.has(parsed.href)) return null;
  const title = input.title.trim();
  return {
    title: title.length > 0 ? title : parsed.hostname,
    url: parsed.href,
    source: parsed.hostname,
    openedAt: input.now,
  };
}

/**
 * Insert `entry` newest-first, deduping by URL: reopening an article
 * moves it to the front with its fresh timestamp and drops the older
 * copy, and anything past the 30 cap evicts the oldest. The result is
 * always sorted by `openedAt` descending (stable for equal stamps).
 */
export function addReadingHistoryEntry(
  entries: readonly ReadingHistoryEntry[],
  entry: ReadingHistoryEntry,
): ReadingHistoryEntry[] {
  const rest = entries.filter((item) => item.url !== entry.url);
  return [entry, ...rest]
    .sort((a, b) => b.openedAt - a.openedAt)
    .slice(0, MAX_READING_HISTORY_ENTRIES);
}

/** Drop the entry for `url` (exact stored URL); unknown URLs are a no-op. */
export function removeReadingHistoryEntry(
  entries: readonly ReadingHistoryEntry[],
  url: string,
): ReadingHistoryEntry[] {
  return entries.filter((item) => item.url !== url);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasExactKeys(
  record: Record<string, unknown>,
  keys: readonly string[],
): boolean {
  const actual = Object.keys(record);
  return (
    actual.length === keys.length &&
    keys.every((key) => Object.prototype.hasOwnProperty.call(record, key))
  );
}

/**
 * Strictly parse a stored history document. Accepts the stored object
 * or its JSON string form; anything else — corrupt JSON, wrong
 * version, extra or missing fields at any level, bad field shapes,
 * duplicate URLs, timestamps not newest-first, or more than the cap —
 * reads as empty, all-or-nothing (the `lib/storage.ts` game-profile
 * stance: broken data is dropped, never partially trusted).
 */
export function parseReadingHistory(value: unknown): ReadingHistoryEntry[] {
  let doc: unknown = value;
  if (typeof doc === 'string') {
    try {
      doc = JSON.parse(doc);
    } catch {
      return [];
    }
  }
  if (!isRecord(doc) || !hasExactKeys(doc, ['version', 'entries'])) return [];
  if (doc.version !== READING_HISTORY_VERSION) return [];
  if (!Array.isArray(doc.entries)) return [];
  if (doc.entries.length > MAX_READING_HISTORY_ENTRIES) return [];

  const entries: ReadingHistoryEntry[] = [];
  const seenUrls = new Set<string>();
  let previousOpenedAt = Number.POSITIVE_INFINITY;
  for (const raw of doc.entries) {
    if (!isRecord(raw) || !hasExactKeys(raw, ['title', 'url', 'source', 'openedAt'])) {
      return [];
    }
    const { title, url, source, openedAt } = raw;
    if (typeof title !== 'string' || title.trim().length === 0) return [];
    if (typeof source !== 'string' || source.trim().length === 0) return [];
    if (typeof url !== 'string' || parseHttpUrl(url) === null) return [];
    if (
      typeof openedAt !== 'number' ||
      !Number.isInteger(openedAt) ||
      openedAt < 0 ||
      openedAt > previousOpenedAt
    ) {
      return [];
    }
    if (seenUrls.has(url)) return [];
    seenUrls.add(url);
    previousOpenedAt = openedAt;
    entries.push({ title, url, source, openedAt });
  }
  return entries;
}

/** The stored document for `entries` (validated again on save). */
export function serializeReadingHistory(
  entries: readonly ReadingHistoryEntry[],
): { version: typeof READING_HISTORY_VERSION; entries: ReadingHistoryEntry[] } {
  return {
    version: READING_HISTORY_VERSION,
    entries: entries.map((entry) => ({ ...entry })),
  };
}

/** Stored history, newest first; any read failure or corrupt data is empty. */
export async function loadReadingHistory(
  store: ReadingHistoryStore,
): Promise<ReadingHistoryEntry[]> {
  try {
    const items = await store.get(READING_HISTORY_KEY);
    return parseReadingHistory(items[READING_HISTORY_KEY]);
  } catch {
    return [];
  }
}

/**
 * Persist `entries` under the history key (an empty list removes the
 * key, like a cleared API key). Off-schema entries are refused with a
 * throw so a bad write never lands; callers that must not break on
 * storage failure go through the record/delete/clear wrappers below.
 */
export async function saveReadingHistory(
  store: ReadingHistoryStore,
  entries: readonly ReadingHistoryEntry[],
): Promise<void> {
  const doc = serializeReadingHistory(entries);
  if (parseReadingHistory(doc).length !== entries.length) {
    throw new Error('invalid reading history');
  }
  if (entries.length === 0) {
    await store.remove(READING_HISTORY_KEY);
    return;
  }
  await store.set({ [READING_HISTORY_KEY]: doc });
}

/**
 * Record one successful article load: build the entry (null when the
 * page is a search-results page, a preset homepage or not http(s) —
 * then nothing is written), dedupe/cap, and persist. Never throws: a
 * storage failure must not break reading, and the computed list is
 * still returned for callers that track it in memory.
 */
export async function recordReadingHistory(
  store: ReadingHistoryStore,
  input: { url: string; title: string; now: number },
): Promise<ReadingHistoryEntry[] | null> {
  const entry = buildReadingHistoryEntry(input);
  if (entry === null) return null;
  const next = addReadingHistoryEntry(await loadReadingHistory(store), entry);
  try {
    await saveReadingHistory(store, next);
  } catch {
    // History is best-effort; the article still opened fine.
  }
  return next;
}

/** Delete one entry by URL and persist the rest. Never throws. */
export async function deleteReadingHistoryEntry(
  store: ReadingHistoryStore,
  url: string,
): Promise<ReadingHistoryEntry[]> {
  const next = removeReadingHistoryEntry(await loadReadingHistory(store), url);
  try {
    await saveReadingHistory(store, next);
  } catch {
    // In-memory removal already happened for the caller; storage retries
    // on the next mutation.
  }
  return next;
}

/** Xoá tất cả: remove the whole history document. Never throws. */
export async function clearReadingHistory(
  store: ReadingHistoryStore,
): Promise<void> {
  try {
    await store.remove(READING_HISTORY_KEY);
  } catch {
    // Best effort; the in-memory list is already empty for the caller.
  }
}

const MINUTE_MS = 60_000;
const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;

/**
 * Compact Vietnamese relative time for a history row: vừa xong / phút /
 * giờ / ngày, falling back to a dd/mm/yyyy date past 30 days.
 */
export function formatReadingHistoryOpenedAt(
  openedAt: number,
  now: number,
): string {
  const elapsed = now - openedAt;
  if (elapsed < MINUTE_MS) return 'Vừa xong';
  if (elapsed < HOUR_MS) return `${Math.floor(elapsed / MINUTE_MS)} phút trước`;
  if (elapsed < DAY_MS) return `${Math.floor(elapsed / HOUR_MS)} giờ trước`;
  if (elapsed < 30 * DAY_MS) return `${Math.floor(elapsed / DAY_MS)} ngày trước`;
  const date = new Date(openedAt);
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${day}/${month}/${date.getFullYear()}`;
}
