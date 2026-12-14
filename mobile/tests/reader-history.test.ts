import { describe, expect, it } from 'vitest';

import { READER_PRESETS } from '@/state/reader-presets';
import {
  MAX_READING_HISTORY_ENTRIES,
  READING_HISTORY_KEY,
  addReadingHistoryEntry,
  buildReadingHistoryEntry,
  clearReadingHistory,
  deleteReadingHistoryEntry,
  formatReadingHistoryOpenedAt,
  isPresetHomepageUrl,
  loadReadingHistory,
  parseReadingHistory,
  recordReadingHistory,
  removeReadingHistoryEntry,
  saveReadingHistory,
  type ReadingHistoryEntry,
  type ReadingHistoryStore,
} from '@/state/reader-history';

/**
 * Reading history (#224, mobile spec §6.10): every successfully opened
 * article on the original page is recorded once (dedupe by URL, newest
 * first, cap 30) — Google search-results pages and exact preset
 * homepages are not articles and never record. Stored data is strict:
 * anything corrupt or off-schema reads as empty, mirroring the game
 * profile's all-or-nothing validation. No article text is ever stored.
 */

const T0 = 1_700_000_000_000;

function entry(overrides: Partial<ReadingHistoryEntry> = {}): ReadingHistoryEntry {
  return {
    title: 'Climate story',
    url: 'https://example.com/story',
    source: 'example.com',
    openedAt: T0,
    ...overrides,
  };
}

function fakeStore(seed: Record<string, unknown> = {}): {
  store: ReadingHistoryStore;
  data: Map<string, unknown>;
} {
  const data = new Map<string, unknown>(Object.entries(seed));
  const store: ReadingHistoryStore = {
    get: async (keys) => {
      if (keys === undefined || keys === null) {
        return Object.fromEntries(data);
      }
      const wanted = Array.isArray(keys) ? keys : [keys];
      const out: Record<string, unknown> = {};
      for (const key of wanted) {
        if (data.has(key)) out[key] = data.get(key);
      }
      return out;
    },
    set: async (items) => {
      for (const [key, value] of Object.entries(items)) data.set(key, value);
    },
    remove: async (keys) => {
      for (const key of Array.isArray(keys) ? keys : [keys]) data.delete(key);
    },
  };
  return { store, data };
}

describe('buildReadingHistoryEntry (#224)', () => {
  it('builds an entry from the final URL + title, source = hostname', () => {
    expect(
      buildReadingHistoryEntry({
        url: 'https://www.voanews.com/a/learning-english/123',
        title: '  Learning English story  ',
        now: T0,
      }),
    ).toEqual({
      title: 'Learning English story',
      url: 'https://www.voanews.com/a/learning-english/123',
      source: 'www.voanews.com',
      openedAt: T0,
    });
  });

  it('falls back to the hostname when the page title is empty', () => {
    expect(
      buildReadingHistoryEntry({
        url: 'https://example.com/story',
        title: '   ',
        now: T0,
      }),
    ).toEqual(entry({ title: 'example.com' }));
  });

  it('never records a Google search-results page', () => {
    for (const url of [
      'https://www.google.com/search?q=climate',
      'https://google.co.uk/search?q=climate',
      'https://www.google.com/search?q=voanews',
    ]) {
      expect(buildReadingHistoryEntry({ url, title: 'climate - Tìm trên Google', now: T0 }), url).toBeNull();
    }
  });

  it('records an article reached by tapping through from Google results', () => {
    expect(
      buildReadingHistoryEntry({
        url: 'https://www.bbc.com/news/articles/c123',
        title: 'BBC story',
        now: T0,
      })?.url,
    ).toBe('https://www.bbc.com/news/articles/c123');
  });

  it('never records an exact preset homepage, but records articles under it', () => {
    for (const preset of READER_PRESETS) {
      expect(isPresetHomepageUrl(preset.url), preset.id).toBe(true);
      expect(
        buildReadingHistoryEntry({ url: preset.url, title: preset.label, now: T0 }),
        preset.id,
      ).toBeNull();
      expect(
        buildReadingHistoryEntry({
          url: `${preset.url.replace(/\/$/, '')}/some-article`,
          title: 'An article',
          now: T0,
        })?.title,
        preset.id,
      ).toBe('An article');
    }
    // No trailing slash still normalizes to the exact preset href.
    expect(isPresetHomepageUrl('https://www.theguardian.com')).toBe(true);
    expect(isPresetHomepageUrl('https://www.theguardian.com/news/2026/story')).toBe(false);
  });

  it('never records the Tuổi Trẻ redirect-final homepage (news.tuoitre.vn)', () => {
    // https://tuoitrenews.vn/ 302-redirects to https://news.tuoitre.vn/,
    // so the WebView reports the FINAL URL on a preset tap; that final
    // homepage must be excluded too, while the literal preset URL stays
    // excluded as well.
    expect(isPresetHomepageUrl('https://tuoitrenews.vn/')).toBe(true);
    expect(isPresetHomepageUrl('https://news.tuoitre.vn/')).toBe(true);
    expect(isPresetHomepageUrl('https://news.tuoitre.vn')).toBe(true);
    for (const url of [
      'https://news.tuoitre.vn/',
      'https://tuoitrenews.vn/',
      'https://news.tuoitre.vn/?utm_source=preset',
    ]) {
      expect(buildReadingHistoryEntry({ url, title: 'Tuổi Trẻ News', now: T0 }), url).toBeNull();
    }
  });

  it('never records the Guardian geo-edition front pages (redirect-final)', () => {
    // https://www.theguardian.com/ 302s to the reader's edition front
    // page (/international from VN IPs; /uk, /us, /au elsewhere), so
    // the WebView reports that FINAL URL on a preset tap; those front
    // pages must be excluded too, while deeper articles still record.
    // (Found on Android emulator QA 2026-12-14: the /international
    // front page had entered history as an "article".)
    for (const url of [
      'https://www.theguardian.com/international',
      'https://www.theguardian.com/uk',
      'https://www.theguardian.com/us',
      'https://www.theguardian.com/au',
      'https://www.theguardian.com/international?utm_source=preset',
      'https://www.theguardian.com/uk/',
    ]) {
      expect(isPresetHomepageUrl(url), url).toBe(true);
      expect(
        buildReadingHistoryEntry({ url, title: 'Latest news, sport and opinion', now: T0 }),
        url,
      ).toBeNull();
    }
    expect(
      buildReadingHistoryEntry({
        url: 'https://www.theguardian.com/international/world/2026/story',
        title: 'A story',
        now: T0,
      }),
    ).toEqual({
      title: 'A story',
      url: 'https://www.theguardian.com/international/world/2026/story',
      source: 'www.theguardian.com',
      openedAt: T0,
    });
    expect(isPresetHomepageUrl('https://www.theguardian.com/uk/news/2026/story')).toBe(false);
  });

  it('excludes preset homepages by origin+pathname across slash/query/fragment variants', () => {
    for (const url of [
      'https://www.theguardian.com',
      'https://www.theguardian.com/',
      'https://www.theguardian.com/?utm_source=x',
      'https://www.theguardian.com/#top',
      'https://www.bbc.co.uk/learningenglish',
      'https://www.bbc.co.uk/learningenglish/',
      'https://www.bbc.co.uk/learningenglish?utm_source=x',
      'https://www.bbc.co.uk/learningenglish/#section',
      'https://learningenglish.voanews.com?utm_source=x',
    ]) {
      expect(isPresetHomepageUrl(url), url).toBe(true);
      expect(buildReadingHistoryEntry({ url, title: 'Homepage', now: T0 }), url).toBeNull();
    }
  });

  it('records a tap-through article on news.tuoitre.vn (deeper path)', () => {
    expect(
      buildReadingHistoryEntry({
        url: 'https://news.tuoitre.vn/thoi-su/story-123.htm?utm_source=x',
        title: 'Tuoi Tre story',
        now: T0,
      }),
    ).toEqual({
      title: 'Tuoi Tre story',
      url: 'https://news.tuoitre.vn/thoi-su/story-123.htm?utm_source=x',
      source: 'news.tuoitre.vn',
      openedAt: T0,
    });
    expect(isPresetHomepageUrl('https://news.tuoitre.vn/thoi-su/story-123.htm')).toBe(false);
  });

  it('refuses non-http(s) and unparseable URLs', () => {
    for (const url of ['ftp://example.com/story', 'about:blank', 'not a url', '']) {
      expect(buildReadingHistoryEntry({ url, title: 'T', now: T0 }), url).toBeNull();
    }
  });

  it('rejects tampered-huge title/url in the builder (length caps)', () => {
    expect(
      buildReadingHistoryEntry({
        url: 'https://example.com/story',
        title: 'x'.repeat(1001),
        now: T0,
      }),
    ).toBeNull();
    expect(
      buildReadingHistoryEntry({
        url: `https://example.com/${'a'.repeat(4100)}`,
        title: 'T',
        now: T0,
      }),
    ).toBeNull();
  });
});

describe('add/remove/clear reading history (#224)', () => {
  it('keeps newest first and caps eviction at exactly 30', () => {
    let entries: ReadingHistoryEntry[] = [];
    for (let i = 0; i < 31; i += 1) {
      entries = addReadingHistoryEntry(
        entries,
        entry({
          title: `Story ${i}`,
          url: `https://example.com/story-${i}`,
          openedAt: T0 + i * 1000,
        }),
      );
    }
    expect(entries).toHaveLength(MAX_READING_HISTORY_ENTRIES);
    expect(MAX_READING_HISTORY_ENTRIES).toBe(30);
    expect(entries[0]?.url).toBe('https://example.com/story-30');
    expect(entries.at(-1)?.url).toBe('https://example.com/story-1');
    expect(
      entries.some((item) => item.url === 'https://example.com/story-0'),
    ).toBe(false);
  });

  it('dedupes by URL: reopening moves to front with a fresh timestamp', () => {
    const first = entry({ openedAt: T0 });
    const second = entry({
      title: 'Other story',
      url: 'https://example.org/other',
      source: 'example.org',
      openedAt: T0 + 1000,
    });
    const reopened = entry({ title: 'Climate story (updated)', openedAt: T0 + 2000 });
    const next = addReadingHistoryEntry(
      addReadingHistoryEntry([first], second),
      reopened,
    );
    expect(next).toEqual([reopened, second]);
  });

  it('removes one entry by URL and clears all', () => {
    const entries = [
      entry({ url: 'https://example.com/a', openedAt: T0 + 1000 }),
      entry({ url: 'https://example.com/b', openedAt: T0 }),
    ];
    expect(removeReadingHistoryEntry(entries, 'https://example.com/a')).toEqual([
      entries[1],
    ]);
    expect(removeReadingHistoryEntry(entries, 'https://example.com/missing')).toEqual(
      entries,
    );
  });
});

describe('parseReadingHistory strict validation (#224)', () => {
  const validDoc = {
    version: 1,
    entries: [
      entry({ openedAt: T0 + 1000 }),
      entry({ url: 'https://example.org/other', source: 'example.org', openedAt: T0 }),
    ],
  };

  it('accepts a well-formed document and a JSON string of one', () => {
    expect(parseReadingHistory(validDoc)).toEqual(validDoc.entries);
    expect(parseReadingHistory(JSON.stringify(validDoc))).toEqual(validDoc.entries);
  });

  it('treats corrupt JSON and non-documents as empty', () => {
    for (const value of [
      undefined,
      null,
      42,
      'not json {',
      '"just a string"',
      [],
      {},
      { version: 1 },
      { entries: [] },
    ]) {
      expect(parseReadingHistory(value), String(value)).toEqual([]);
    }
  });

  it('rejects wrong version and extra fields at any level', () => {
    expect(parseReadingHistory({ ...validDoc, version: 2 })).toEqual([]);
    expect(parseReadingHistory({ ...validDoc, extra: true })).toEqual([]);
    expect(
      parseReadingHistory({
        version: 1,
        entries: [{ ...validDoc.entries[0], text: 'full article text' }],
      }),
    ).toEqual([]);
    expect(
      parseReadingHistory({
        version: 1,
        entries: [
          {
            title: 'T',
            url: 'https://example.com/a',
            source: 'example.com',
          },
        ],
      }),
    ).toEqual([]);
  });

  it('rejects wrong field shapes anywhere -> empty (all-or-nothing)', () => {
    const badDocs: unknown[] = [
      { version: 1, entries: [{ ...entry(), openedAt: -1 }] },
      { version: 1, entries: [{ ...entry(), openedAt: 1.5 }] },
      { version: 1, entries: [{ ...entry(), title: '' }] },
      { version: 1, entries: [{ ...entry(), source: ' ' }] },
      { version: 1, entries: [{ ...entry(), url: 'ftp://example.com/a' }] },
      { version: 1, entries: [{ ...entry(), url: 'relative/path' }] },
      { version: 1, entries: [validDoc.entries[0], { ...entry(), title: 7 }] },
      // Duplicate URL and out-of-order timestamps break the invariants.
      { version: 1, entries: [entry(), entry()] },
      // Duplicates are keyed on the NORMALIZED href: the bare origin and
      // its trailing-slash form are the same URL.
      {
        version: 1,
        entries: [
          entry({ url: 'https://example.com', openedAt: T0 + 1000 }),
          entry({ url: 'https://example.com/', openedAt: T0 }),
        ],
      },
      // Source must be the URL's hostname, not free text.
      { version: 1, entries: [{ ...entry(), source: 'evil.example.com' }] },
      { version: 1, entries: [{ ...entry(), source: 'example.com ' }] },
      // Tampered-huge strings are rejected wholesale (all-or-nothing).
      { version: 1, entries: [{ ...entry(), title: 'x'.repeat(1001) }] },
      {
        version: 1,
        entries: [{ ...entry(), url: `https://example.com/${'a'.repeat(4100)}` }],
      },
      { version: 1, entries: [{ ...entry(), source: 'x'.repeat(254) }] },
      {
        version: 1,
        entries: [entry({ openedAt: T0 }), entry({ openedAt: T0 + 1000 })],
      },
      // Over the 30 cap is off-schema, not silently truncated on read.
      {
        version: 1,
        entries: Array.from({ length: 31 }, (_, i) =>
          entry({ url: `https://example.com/s-${i}`, openedAt: T0 + 1000 - i }),
        ),
      },
    ];
    for (const doc of badDocs) {
      expect(parseReadingHistory(doc)).toEqual([]);
    }
  });
});

describe('reading history store round-trip (#224)', () => {
  it('records, loads, deletes one and clears all through the area', async () => {
    const { store, data } = fakeStore();

    const afterFirst = await recordReadingHistory(store, {
      url: 'https://example.com/story',
      title: 'Climate story',
      now: T0,
    });
    expect(afterFirst).toEqual([entry()]);
    expect(data.has(READING_HISTORY_KEY)).toBe(true);
    // Only metadata is persisted — no article text field exists.
    const stored = data.get(READING_HISTORY_KEY) as { entries: unknown[] };
    expect(Object.keys(stored.entries[0] as object).sort()).toEqual([
      'openedAt',
      'source',
      'title',
      'url',
    ]);

    await recordReadingHistory(store, {
      url: 'https://example.org/other',
      title: 'Other story',
      now: T0 + 1000,
    });
    expect((await loadReadingHistory(store)).map((item) => item.url)).toEqual([
      'https://example.org/other',
      'https://example.com/story',
    ]);

    const afterDelete = await deleteReadingHistoryEntry(
      store,
      'https://example.org/other',
    );
    expect(afterDelete.map((item) => item.url)).toEqual([
      'https://example.com/story',
    ]);

    await clearReadingHistory(store);
    expect(await loadReadingHistory(store)).toEqual([]);
    expect(data.has(READING_HISTORY_KEY)).toBe(false);
  });

  it('does not write anything for ineligible pages', async () => {
    const { store, data } = fakeStore();
    await expect(
      recordReadingHistory(store, {
        url: 'https://www.google.com/search?q=climate',
        title: 'Search',
        now: T0,
      }),
    ).resolves.toBeNull();
    await expect(
      recordReadingHistory(store, {
        url: 'https://www.theguardian.com/',
        title: 'Guardian',
        now: T0,
      }),
    ).resolves.toBeNull();
    expect(data.size).toBe(0);
  });

  it('reads corrupt stored data as empty and overwrites it on next record', async () => {
    const { store } = fakeStore({ [READING_HISTORY_KEY]: { nope: true } });
    expect(await loadReadingHistory(store)).toEqual([]);
    const next = await recordReadingHistory(store, {
      url: 'https://example.com/story',
      title: 'Climate story',
      now: T0,
    });
    expect(next).toEqual([entry()]);
    expect(await loadReadingHistory(store)).toEqual([entry()]);
  });

  it('never throws when the area fails', async () => {
    const store: ReadingHistoryStore = {
      get: async () => {
        throw new Error('db gone');
      },
      set: async () => {
        throw new Error('db gone');
      },
      remove: async () => {
        throw new Error('db gone');
      },
    };
    expect(await loadReadingHistory(store)).toEqual([]);
    await expect(
      recordReadingHistory(store, {
        url: 'https://example.com/story',
        title: 'Climate story',
        now: T0,
      }),
    ).resolves.toEqual([entry()]);
  });

  it('serializes concurrent records so neither entry is lost', async () => {
    const { store } = fakeStore();
    await Promise.all([
      recordReadingHistory(store, {
        url: 'https://example.com/first',
        title: 'First',
        now: T0,
      }),
      recordReadingHistory(store, {
        url: 'https://example.org/second',
        title: 'Second',
        now: T0 + 1000,
      }),
    ]);
    expect((await loadReadingHistory(store)).map((item) => item.url)).toEqual([
      'https://example.org/second',
      'https://example.com/first',
    ]);
  });

  it('serializes concurrent cross-instance deletes (no resurrection)', async () => {
    const { store } = fakeStore();
    await recordReadingHistory(store, {
      url: 'https://example.com/a',
      title: 'A',
      now: T0,
    });
    await recordReadingHistory(store, {
      url: 'https://example.com/b',
      title: 'B',
      now: T0 + 1000,
    });
    await Promise.all([
      deleteReadingHistoryEntry(store, 'https://example.com/a'),
      deleteReadingHistoryEntry(store, 'https://example.com/b'),
    ]);
    expect(await loadReadingHistory(store)).toEqual([]);
  });

  it('saveReadingHistory refuses off-schema entries', async () => {
    const { store } = fakeStore();
    await expect(
      saveReadingHistory(store, [entry({ title: '' })]),
    ).rejects.toThrow();
  });
});

describe('formatReadingHistoryOpenedAt (#224)', () => {
  it('renders relative Vietnamese times', () => {
    expect(formatReadingHistoryOpenedAt(T0, T0 + 30_000)).toBe('Vừa xong');
    expect(formatReadingHistoryOpenedAt(T0, T0 + 5 * 60_000)).toBe('5 phút trước');
    expect(formatReadingHistoryOpenedAt(T0, T0 + 3 * 3_600_000)).toBe('3 giờ trước');
    expect(formatReadingHistoryOpenedAt(T0, T0 + 2 * 86_400_000)).toBe('2 ngày trước');
  });

  it('falls back to a dd/mm/yyyy date for old entries', () => {
    const opened = new Date(2026, 0, 5).getTime();
    expect(formatReadingHistoryOpenedAt(opened, opened + 40 * 86_400_000)).toBe(
      '05/01/2026',
    );
  });
});
