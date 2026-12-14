/**
 * Local reading history for Trình duyệt dịch (#224, mobile spec
 * §6.10): every article opened successfully on the original page —
 * from Google tap-through, a preset tap-through, a pasted address or
 * a reopen from this history — is recorded once as
 * `{ title, url, source (hostname), openedAt }`, newest first, capped
 * at 30. Google search-results pages and the preset homepages
 * (matched by origin+pathname) are not articles and never record;
 * tapping through from either to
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
/**
 * Generous length caps (parse hardening): real headlines/hosts/URLs sit
 * far below these, so a tampered stored document carrying huge strings
 * is rejected wholesale instead of trusted.
 */
export const MAX_READING_HISTORY_TITLE_CHARS = 1000;
export const MAX_READING_HISTORY_URL_CHARS = 4096;
export const MAX_READING_HISTORY_SOURCE_CHARS = 253;

export type ReadingHistoryEntry = {
  title: string;
  url: string;
  source: string;
  openedAt: number;
};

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
 * Homepage identity key: origin + pathname only, trailing slashes
 * stripped (root stays `/`). Query and fragment never distinguish a
 * homepage from itself, and a section homepage matches with or
 * without its trailing slash (`/learningenglish` ≡ `/learningenglish/`).
 */
function homepageKey(parsed: URL): string {
  const pathname = parsed.pathname.replace(/\/+$/, '') || '/';
  return `${parsed.origin}${pathname}`;
}

/**
 * Redirect-final preset homepages: presets whose root URL
 * redirects before the WebView reports `pageLoaded` — Tuổi Trẻ News
 * (tuoitrenews.vn/ → news.tuoitre.vn/) and the Guardian, whose root
 * 302s to the reader's geo-edition front page (/international from
 * VN IPs; /uk, /us, /au elsewhere; verified on-device 2026-12-14).
 * The FINAL URLs are excluded alongside the literal preset URLs;
 * deeper article paths on those hosts still record.
 */
const REDIRECT_FINAL_PRESET_HOMEPAGES: readonly string[] = [
  'https://news.tuoitre.vn/',
  'https://www.theguardian.com/international',
  'https://www.theguardian.com/uk',
  'https://www.theguardian.com/us',
  'https://www.theguardian.com/au',
];

const PRESET_HOMEPAGE_KEYS: ReadonlySet<string> = new Set(
  [
    ...READER_PRESETS.map((preset) => preset.url),
    ...REDIRECT_FINAL_PRESET_HOMEPAGES,
  ]
    .map((value) => parseHttpUrl(value))
    .filter((parsed): parsed is URL => parsed !== null)
    .map((parsed) => homepageKey(parsed)),
);

/**
 * Whether a loaded URL is one of the fixed preset homepages (#219
 * destinations plus redirect-final targets), compared by origin +
 * pathname so slash/query/fragment variants still count as the
 * homepage: a preset homepage itself is not an article and never
 * enters history, while any deeper URL does.
 */
export function isPresetHomepageUrl(url: string): boolean {
  const parsed = parseHttpUrl(url);
  return parsed !== null && PRESET_HOMEPAGE_KEYS.has(homepageKey(parsed));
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
  if (parsed.href.length > MAX_READING_HISTORY_URL_CHARS) return null;
  if (parsed.hostname.length > MAX_READING_HISTORY_SOURCE_CHARS) return null;
  if (isGoogleSearchPageUrl(parsed.href)) return null;
  if (PRESET_HOMEPAGE_KEYS.has(homepageKey(parsed))) return null;
  const title = input.title.trim();
  if (title.length > MAX_READING_HISTORY_TITLE_CHARS) return null;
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
    if (
      typeof title !== 'string' ||
      title.trim().length === 0 ||
      title.length > MAX_READING_HISTORY_TITLE_CHARS
    ) {
      return [];
    }
    if (
      typeof source !== 'string' ||
      source.trim().length === 0 ||
      source.length > MAX_READING_HISTORY_SOURCE_CHARS
    ) {
      return [];
    }
    if (typeof url !== 'string' || url.length > MAX_READING_HISTORY_URL_CHARS) return [];
    const parsed = parseHttpUrl(url);
    if (parsed === null) return [];
    if (source !== parsed.hostname) return [];
    if (
      typeof openedAt !== 'number' ||
      !Number.isInteger(openedAt) ||
      openedAt < 0 ||
      openedAt > previousOpenedAt
    ) {
      return [];
    }
    // Duplicates key on the normalized href, so a bare origin and its
    // trailing-slash form are the same stored URL.
    if (seenUrls.has(parsed.href)) return [];
    seenUrls.add(parsed.href);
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
 * ONE module-level chain serializing every history mutation (record /
 * delete / clear), across component instances: the Article screen's
 * per-instance chain alone let ReaderHome delete/clear race a record
 * (or a second screen instance), resurrecting rows or losing entries
 * to interleaved load-modify-write cycles.
 */
let historyMutationChain: Promise<void> = Promise.resolve();

function enqueueReadingHistoryMutation<T>(
  operation: () => Promise<T>,
): Promise<T> {
  const run = historyMutationChain.then(operation, operation);
  historyMutationChain = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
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
  return enqueueReadingHistoryMutation(async () => {
    const next = addReadingHistoryEntry(await loadReadingHistory(store), entry);
    try {
      await saveReadingHistory(store, next);
    } catch {
      // History is best-effort; the article still opened fine.
    }
    return next;
  });
}

/** Delete one entry by URL and persist the rest. Never throws. */
export function deleteReadingHistoryEntry(
  store: ReadingHistoryStore,
  url: string,
): Promise<ReadingHistoryEntry[]> {
  return enqueueReadingHistoryMutation(async () => {
    const next = removeReadingHistoryEntry(await loadReadingHistory(store), url);
    try {
      await saveReadingHistory(store, next);
    } catch {
      // In-memory removal already happened for the caller; storage retries
      // on the next mutation.
    }
    return next;
  });
}

/** Xoá tất cả: remove the whole history document. Never throws. */
export function clearReadingHistory(
  store: ReadingHistoryStore,
): Promise<void> {
  return enqueueReadingHistoryMutation(async () => {
    try {
      await store.remove(READING_HISTORY_KEY);
    } catch {
      // Best effort; the in-memory list is already empty for the caller.
    }
  });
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
