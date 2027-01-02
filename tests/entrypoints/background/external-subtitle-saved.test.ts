/**
 * Background handlers for saved external subtitles: load/save/delete/clear
 * validate records, apply LRU eviction and keep the content script decoupled
 * from the extension-owned IndexedDB.
 */
import { describe, expect, it } from 'vitest';

import type { ExternalSubtitleTrack } from '@/lib/external-subtitle';
import {
  EXTERNAL_SUBTITLE_SAVED_MAX_PAGES,
  EXTERNAL_SUBTITLE_SAVED_MAX_RECORD_BYTES,
  type ExternalSubtitleSavedMeta,
  type ExternalSubtitleSavedRecord,
} from '@/lib/external-subtitle-saved';
import {
  createExternalSubtitleSavedHandlers,
  type ExternalSubtitleSavedStore,
} from '@/entrypoints/background/external-subtitle-saved';

function track(text = 'Hello'): ExternalSubtitleTrack {
  return {
    name: 'movie.srt',
    cues: [{ startMs: 1_000, endMs: 2_000, text }],
  };
}

function fixtureRecord(
  pageKey = 'https://films.example/watch/1',
): ExternalSubtitleSavedRecord {
  return {
    version: 1,
    pageKey,
    primary: track(),
    offsetSeconds: 0,
    secondaryOffsetSeconds: 0,
    updatedAt: 10,
  };
}

function createFakeStore(initial?: {
  records?: ExternalSubtitleSavedRecord[];
  meta?: ExternalSubtitleSavedMeta[];
}) {
  const records = new Map<string, unknown>();
  const meta = new Map<string, ExternalSubtitleSavedMeta>();
  for (const record of initial?.records ?? []) {
    records.set(record.pageKey, record);
  }
  for (const entry of initial?.meta ?? []) {
    meta.set(entry.pageKey, entry);
  }
  const calls: string[] = [];
  let failNext = false;
  let listMetaDelayMs = 0;
  const store: ExternalSubtitleSavedStore = {
    get: async (pageKey) => {
      calls.push(`get:${pageKey}`);
      if (failNext) throw new Error('boom');
      return records.get(pageKey) ?? null;
    },
    listMeta: async () => {
      calls.push('listMeta');
      if (listMetaDelayMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, listMetaDelayMs));
      }
      if (failNext) throw new Error('boom');
      return [...meta.values()];
    },
    put: async (record, entry, evict) => {
      calls.push(`put:${record.pageKey}:evict=${evict.join(',')}`);
      if (failNext) throw new Error('boom');
      for (const key of evict) {
        records.delete(key);
        meta.delete(key);
      }
      records.set(record.pageKey, record);
      meta.set(entry.pageKey, entry);
    },
    remove: async (pageKey) => {
      calls.push(`remove:${pageKey}`);
      if (failNext) throw new Error('boom');
      records.delete(pageKey);
      meta.delete(pageKey);
    },
    clear: async () => {
      calls.push('clear');
      if (failNext) throw new Error('boom');
      records.clear();
      meta.clear();
    },
  };
  return {
    store,
    records,
    meta,
    calls,
    failNext: (value: boolean) => {
      failNext = value;
    },
    setListMetaDelay: (ms: number) => {
      listMetaDelayMs = ms;
    },
  };
}

describe('external subtitle saved background handlers', () => {
  it('loads a valid record by normalized page key and drops corrupt ones', async () => {
    const fake = createFakeStore({
      records: [
        {
          ...fixtureRecord('https://films.example/watch/1'),
          offsetSeconds: 2.5,
        },
      ],
    });
    fake.records.set(
      'https://films.example/watch/broken',
      { version: 1, pageKey: 'https://films.example/watch/broken' },
    );
    const handlers = createExternalSubtitleSavedHandlers(fake.store, {
      now: () => 100,
    });

    const found = await handlers.load(
      'https://Films.Example/watch/1#t=10',
    );
    expect(found).toEqual({
      ok: true,
      record: { ...fixtureRecord(), offsetSeconds: 2.5 },
    });

    const corrupt = await handlers.load('https://films.example/watch/broken');
    expect(corrupt).toEqual({ ok: true, record: null });
    expect(fake.records.has('https://films.example/watch/broken')).toBe(false);

    expect(await handlers.load('https://films.example/missing')).toEqual({
      ok: true,
      record: null,
    });
    expect(await handlers.load('chrome://extensions')).toEqual({
      ok: false,
      error: 'invalid',
    });
  });

  it('saves a validated record with stamped time and clamped offset', async () => {
    const fake = createFakeStore();
    const handlers = createExternalSubtitleSavedHandlers(fake.store, {
      now: () => 7_777,
    });

    const response = await handlers.save({
      type: 'SAVE_EXTERNAL_SUBTITLE_SAVED',
      pageKey: 'https://Films.Example/watch/2#x',
      primary: track(),
      offsetSeconds: -99_999,
      secondaryOffsetSeconds: 99_999,
    });
    expect(response).toEqual({ ok: true });
    expect(fake.records.get('https://films.example/watch/2')).toEqual({
      version: 1,
      pageKey: 'https://films.example/watch/2',
      primary: track(),
      offsetSeconds: -3600,
      secondaryOffsetSeconds: 3600,
      updatedAt: 7_777,
    });
    expect(fake.meta.get('https://films.example/watch/2')?.updatedAt).toBe(
      7_777,
    );
    expect(
      fake.meta.get('https://films.example/watch/2')?.bytes,
    ).toBeGreaterThan(0);
  });

  it('evicts the least recently used pages when saving past the page cap', async () => {
    const existing = Array.from(
      { length: EXTERNAL_SUBTITLE_SAVED_MAX_PAGES },
      (_, index) => {
        const pageKey = `https://films.example/watch/${index}`;
        return {
          record: fixtureRecord(pageKey),
          meta: { pageKey, updatedAt: index, bytes: 100 },
        };
      },
    );
    const fake = createFakeStore({
      records: existing.map((entry) => entry.record),
      meta: existing.map((entry) => entry.meta),
    });
    const handlers = createExternalSubtitleSavedHandlers(fake.store, {
      now: () => 99,
    });

    const response = await handlers.save({
      type: 'SAVE_EXTERNAL_SUBTITLE_SAVED',
      pageKey: 'https://films.example/watch/new',
      primary: track(),
      offsetSeconds: 0,
    });
    expect(response).toEqual({ ok: true });
    expect(fake.records.has('https://films.example/watch/0')).toBe(false);
    expect(fake.meta.has('https://films.example/watch/0')).toBe(false);
    expect(fake.records.size).toBe(EXTERNAL_SUBTITLE_SAVED_MAX_PAGES);
  });

  it('rejects invalid or oversized saves without touching the store', async () => {
    const fake = createFakeStore();
    const handlers = createExternalSubtitleSavedHandlers(fake.store, {
      now: () => 5,
    });

    expect(
      await handlers.save({
        type: 'SAVE_EXTERNAL_SUBTITLE_SAVED',
        pageKey: 'not a url',
        primary: track(),
        offsetSeconds: 0,
      }),
    ).toEqual({ ok: false, error: 'invalid' });

    expect(
      await handlers.save({
        type: 'SAVE_EXTERNAL_SUBTITLE_SAVED',
        pageKey: 'https://films.example/watch/1',
        primary: track('x'.repeat(EXTERNAL_SUBTITLE_SAVED_MAX_RECORD_BYTES + 64)),
        offsetSeconds: 0,
      }),
    ).toEqual({ ok: false, error: 'too-large' });
    expect(fake.calls).toEqual([]);
  });

  it('deletes one page and clears the whole store', async () => {
    const fake = createFakeStore({
      records: [
        fixtureRecord('https://films.example/watch/1'),
        fixtureRecord('https://films.example/watch/2'),
      ],
      meta: [
        {
          pageKey: 'https://films.example/watch/1',
          updatedAt: 1,
          bytes: 100,
        },
        {
          pageKey: 'https://films.example/watch/2',
          updatedAt: 2,
          bytes: 100,
        },
      ],
    });
    const handlers = createExternalSubtitleSavedHandlers(fake.store, {
      now: () => 1,
    });

    expect(
      await handlers.remove('https://films.example/watch/1#hash'),
    ).toEqual({ ok: true });
    expect(fake.records.has('https://films.example/watch/1')).toBe(false);
    expect(fake.records.has('https://films.example/watch/2')).toBe(true);

    expect(await handlers.remove('nope')).toEqual({
      ok: false,
      error: 'invalid',
    });

    expect(await handlers.clear()).toEqual({ ok: true });
    expect(fake.records.size).toBe(0);
    expect(fake.meta.size).toBe(0);
  });

  it('saves and loads both the primary and secondary tracks together', async () => {
    const fake = createFakeStore();
    const handlers = createExternalSubtitleSavedHandlers(fake.store, {
      now: () => 4_444,
    });
    const secondary = track('Xin chào');

    const response = await handlers.save({
      type: 'SAVE_EXTERNAL_SUBTITLE_SAVED',
      pageKey: 'https://films.example/watch/pair#frag',
      primary: track(),
      secondary,
      offsetSeconds: 0.5,
      secondaryOffsetSeconds: -1.7,
    });
    expect(response).toEqual({ ok: true });
    expect(fake.records.get('https://films.example/watch/pair')).toEqual({
      version: 1,
      pageKey: 'https://films.example/watch/pair',
      primary: track(),
      secondary,
      offsetSeconds: 0.5,
      secondaryOffsetSeconds: -1.7,
      updatedAt: 4_444,
    });

    const loaded = await handlers.load('https://films.example/watch/pair');
    expect(loaded).toEqual({
      ok: true,
      record: {
        version: 1,
        pageKey: 'https://films.example/watch/pair',
        primary: track(),
        secondary,
        offsetSeconds: 0.5,
        secondaryOffsetSeconds: -1.7,
        updatedAt: 4_444,
      },
    });

    // Saving again without a secondary slot drops the old one.
    await handlers.save({
      type: 'SAVE_EXTERNAL_SUBTITLE_SAVED',
      pageKey: 'https://films.example/watch/pair',
      primary: track(),
      offsetSeconds: 0.5,
      secondaryOffsetSeconds: 0,
    });
    const replaced = await handlers.load('https://films.example/watch/pair');
    expect(replaced.ok && replaced.record?.secondary).toBeUndefined();
    expect(replaced.ok && replaced.record?.secondaryOffsetSeconds).toBe(0);
  });

  it('loads legacy records without a secondary offset as 0 and migrates them on load', async () => {
    const legacy = {
      version: 1,
      pageKey: 'https://films.example/watch/legacy',
      primary: track(),
      offsetSeconds: 1.4,
      updatedAt: 12,
    };
    const fake = createFakeStore({ meta: [] });
    fake.records.set('https://films.example/watch/legacy', legacy);
    fake.meta.set('https://films.example/watch/legacy', {
      pageKey: 'https://films.example/watch/legacy',
      updatedAt: 12,
      bytes: 100,
    });
    const handlers = createExternalSubtitleSavedHandlers(fake.store, {
      now: () => 100,
    });

    const loaded = await handlers.load('https://films.example/watch/legacy');
    expect(loaded).toEqual({
      ok: true,
      record: {
        version: 1,
        pageKey: 'https://films.example/watch/legacy',
        primary: track(),
        offsetSeconds: 1.4,
        secondaryOffsetSeconds: 0,
        updatedAt: 12,
      },
    });
    expect(fake.records.get('https://films.example/watch/legacy')).toEqual({
      version: 1,
      pageKey: 'https://films.example/watch/legacy',
      primary: track(),
      offsetSeconds: 1.4,
      secondaryOffsetSeconds: 0,
      updatedAt: 12,
    });
    expect(
      fake.meta.get('https://films.example/watch/legacy')?.updatedAt,
    ).toBe(12);
  });

  it('restores a legacy record saved under the old page key by re-keying the newest match', async () => {
    const oldKey = 'https://films.example/watch?b=2&a=1&utm_source=x';
    const olderOldKey = 'https://films.example/watch?utm_medium=y&a=1&b=2';
    const otherId = 'https://films.example/watch?ep=9&a=1&b=2';
    const older: ExternalSubtitleSavedRecord = {
      ...fixtureRecord(olderOldKey),
      offsetSeconds: 1,
      updatedAt: 10,
    };
    const newer: ExternalSubtitleSavedRecord = {
      ...fixtureRecord(oldKey),
      offsetSeconds: 2.5,
      updatedAt: 20,
    };
    const unrelated: ExternalSubtitleSavedRecord = {
      ...fixtureRecord(otherId),
      updatedAt: 99,
    };
    const fake = createFakeStore({
      records: [older, newer, unrelated],
      meta: [
        { pageKey: olderOldKey, updatedAt: 10, bytes: 100 },
        { pageKey: oldKey, updatedAt: 20, bytes: 100 },
        { pageKey: otherId, updatedAt: 99, bytes: 100 },
      ],
    });
    const handlers = createExternalSubtitleSavedHandlers(fake.store, {
      now: () => 100,
    });

    const loaded = await handlers.load(
      'https://films.example/watch?a=1&b=2&token=rotating#t=5',
    );
    expect(loaded).toEqual({
      ok: true,
      record: {
        ...fixtureRecord('https://films.example/watch?a=1&b=2'),
        offsetSeconds: 2.5,
        updatedAt: 20,
      },
    });
    // Re-keyed under the stable key and the legacy duplicates removed.
    expect(fake.records.has('https://films.example/watch?a=1&b=2')).toBe(true);
    expect(fake.records.has(oldKey)).toBe(false);
    expect(fake.records.has(olderOldKey)).toBe(false);
    expect(
      fake.meta.has('https://films.example/watch?a=1&b=2'),
    ).toBe(true);
    // A page differing by a meaningful id stays untouched.
    expect(fake.records.has(otherId)).toBe(true);

    // A second load hits the re-keyed record directly.
    const again = await handlers.load(
      'https://films.example/watch?b=2&a=1&utm_campaign=z',
    );
    expect(again.ok && again.record?.offsetSeconds).toBe(2.5);
  });

  it('never falls back across different paths, hosts or meaningful ids', async () => {
    const fake = createFakeStore({
      records: [
        fixtureRecord('https://films.example/watch?ep=1&utm_source=x'),
        fixtureRecord('https://films.example/watch-old?ep=2'),
        fixtureRecord('https://other.example/watch?ep=2'),
      ],
      meta: [
        {
          pageKey: 'https://films.example/watch?ep=1&utm_source=x',
          updatedAt: 1,
          bytes: 100,
        },
        {
          pageKey: 'https://films.example/watch-old?ep=2',
          updatedAt: 2,
          bytes: 100,
        },
        {
          pageKey: 'https://other.example/watch?ep=2',
          updatedAt: 3,
          bytes: 100,
        },
      ],
    });
    const handlers = createExternalSubtitleSavedHandlers(fake.store, {
      now: () => 100,
    });
    expect(await handlers.load('https://films.example/watch?ep=2')).toEqual({
      ok: true,
      record: null,
    });
    expect(fake.records.size).toBe(3);
  });

  it('deletes legacy-keyed records for the same normalized page', async () => {
    const oldKey = 'https://films.example/watch?ep=2&utm_source=x';
    const other = 'https://films.example/watch?ep=3';
    const fake = createFakeStore({
      records: [fixtureRecord(oldKey), fixtureRecord(other)],
      meta: [
        { pageKey: oldKey, updatedAt: 1, bytes: 100 },
        { pageKey: other, updatedAt: 2, bytes: 100 },
      ],
    });
    const handlers = createExternalSubtitleSavedHandlers(fake.store, {
      now: () => 100,
    });
    expect(
      await handlers.remove('https://films.example/watch?ep=2#x'),
    ).toEqual({ ok: true });
    expect(fake.records.has(oldKey)).toBe(false);
    expect(fake.meta.has(oldKey)).toBe(false);
    expect(fake.records.has(other)).toBe(true);
  });

  it('serializes concurrent saves so eviction never exceeds the page cap', async () => {
    const existing = Array.from(
      { length: EXTERNAL_SUBTITLE_SAVED_MAX_PAGES - 1 },
      (_, index) => {
        const pageKey = `https://films.example/watch/${index}`;
        return {
          record: { ...fixtureRecord(pageKey), updatedAt: index },
          meta: { pageKey, updatedAt: index, bytes: 100 },
        };
      },
    );
    const fake = createFakeStore({
      records: existing.map((entry) => entry.record),
      meta: existing.map((entry) => entry.meta),
    });
    // Force both saves to overlap on listMeta if they were not serialized.
    fake.setListMetaDelay(10);
    let clock = 100;
    const handlers = createExternalSubtitleSavedHandlers(fake.store, {
      now: () => ++clock,
    });
    const [first, second] = await Promise.all([
      handlers.save({
        type: 'SAVE_EXTERNAL_SUBTITLE_SAVED',
        pageKey: 'https://films.example/watch/a',
        primary: track('A'),
        offsetSeconds: 0,
      }),
      handlers.save({
        type: 'SAVE_EXTERNAL_SUBTITLE_SAVED',
        pageKey: 'https://films.example/watch/b',
        primary: track('B'),
        offsetSeconds: 0,
      }),
    ]);
    expect(first).toEqual({ ok: true });
    expect(second).toEqual({ ok: true });
    expect(fake.records.size).toBe(EXTERNAL_SUBTITLE_SAVED_MAX_PAGES);
    expect(fake.records.has('https://films.example/watch/a')).toBe(true);
    expect(fake.records.has('https://films.example/watch/b')).toBe(true);
    expect(fake.records.has('https://films.example/watch/0')).toBe(false);
  });

  it('maps store failures to unavailable without losing the caller state', async () => {
    const fake = createFakeStore();
    const handlers = createExternalSubtitleSavedHandlers(fake.store, {
      now: () => 1,
    });
    fake.failNext(true);

    expect(await handlers.load('https://films.example/watch/1')).toEqual({
      ok: false,
      error: 'unavailable',
    });
    expect(
      await handlers.save({
        type: 'SAVE_EXTERNAL_SUBTITLE_SAVED',
        pageKey: 'https://films.example/watch/1',
        primary: track(),
        offsetSeconds: 0,
      }),
    ).toEqual({ ok: false, error: 'unavailable' });
    expect(
      await handlers.remove('https://films.example/watch/1'),
    ).toEqual({ ok: false, error: 'unavailable' });
    expect(await handlers.clear()).toEqual({
      ok: false,
      error: 'unavailable',
    });
  });
});
