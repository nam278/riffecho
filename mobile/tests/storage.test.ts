import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  MOBILE_STORAGE_LIMITS,
  createIndexedDbArea,
  createMobileStorage,
} from '@/platform/storage';
import {
  AI_TRANSLATION_TTL_MS,
  MAX_AI_ANSWERS,
  MAX_AI_TRANSLATION_ENTRIES,
  MAX_AI_TRANSLATION_VIDEOS,
} from '@riff/lib/storage';

let dbName: string;

beforeEach(() => {
  dbName = `riffecho-test-${crypto.randomUUID()}`;
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('createIndexedDbArea', () => {
  it('sets, gets single keys, arrays and all keys', async () => {
    const area = createIndexedDbArea(dbName);
    await area.set({ a: 1, b: 'two' });

    expect(await area.get('a')).toEqual({ a: 1 });
    expect(await area.get(['a', 'b'])).toEqual({ a: 1, b: 'two' });
    expect(await area.get(null)).toEqual({ a: 1, b: 'two' });
  });

  it('removes keys and omits missing values from the result', async () => {
    const area = createIndexedDbArea(dbName);
    await area.set({ a: 1, b: 2 });

    await area.remove('a');

    expect(await area.get(['a', 'b'])).toEqual({ b: 2 });
  });

  it('reports the UTF-8 JSON byte size of the requested keys', async () => {
    const area = createIndexedDbArea(dbName);
    await area.set({ a: 'abc', b: 'def' });

    expect(await area.getBytesInUse('a')).toBe(6);
    expect(await area.getBytesInUse()).toBe(12);
  });

  it('surfaces an IndexedDB open failure and retries after it clears', async () => {
    const request = {
      onerror: null as ((event: Event) => void) | null,
      onsuccess: null as ((event: Event) => void) | null,
      onupgradeneeded: null as ((event: Event) => void) | null,
      onblocked: null as ((event: Event) => void) | null,
      error: new Error('open failed'),
    };
    const open = vi
      .spyOn(IDBFactory.prototype, 'open')
      .mockImplementation(() => {
        queueMicrotask(() => request.onerror?.(new Event('error')));
        return request as unknown as IDBOpenDBRequest;
      });

    const area = createIndexedDbArea(dbName);
    await expect(area.set({ a: 1 })).rejects.toThrow('open failed');

    open.mockRestore();

    await expect(area.set({ a: 1 })).resolves.toBeUndefined();
  });

  it('surfaces a transaction abort from the adapter', async () => {
    vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(() => {
      throw new DOMException('quota exceeded', 'QuotaExceededError');
    });

    const area = createIndexedDbArea(dbName);

    await expect(area.set({ a: 1 })).rejects.toThrow(/quota/i);
  });

  it('notifies onChanged listeners for writes and removals until removed', async () => {
    const area = createIndexedDbArea(dbName);
    const heard = vi.fn();
    area.onChanged?.addListener(heard);

    await area.set({ a: 1 });
    expect(heard).toHaveBeenLastCalledWith({ a: { newValue: 1 } });

    await area.remove('a');
    expect(heard).toHaveBeenLastCalledWith({ a: {} });

    area.onChanged?.removeListener(heard);
    await area.set({ b: 2 });
    expect(heard).toHaveBeenCalledTimes(2);
  });
});

describe('createMobileStorage', () => {
  it('tells watchSettings about index writes', async () => {
    const storage = createMobileStorage(createIndexedDbArea(dbName));
    await storage.getIndex();
    const heard = vi.fn();
    const stop = storage.watchSettings(heard);

    await storage.updateSettings({ autoScroll: false });
    expect(heard).toHaveBeenCalledTimes(1);

    stop();
    await storage.updateSettings({ autoScroll: true });
    expect(heard).toHaveBeenCalledTimes(1);
  });

  it('keeps AI caches wider than the extension defaults', () => {
    expect(MOBILE_STORAGE_LIMITS.maxAiTranslationVideos).toBeGreaterThan(
      MAX_AI_TRANSLATION_VIDEOS,
    );
    expect(MOBILE_STORAGE_LIMITS.maxAiTranslationEntries).toBeGreaterThan(
      MAX_AI_TRANSLATION_ENTRIES,
    );
    expect(MOBILE_STORAGE_LIMITS.maxAiAnswers).toBeGreaterThan(
      MAX_AI_ANSWERS,
    );
    expect(MOBILE_STORAGE_LIMITS.aiCacheTtlMs).toBeGreaterThan(
      AI_TRANSLATION_TTL_MS,
    );
  });

  it('keeps up to 200 videos and 30 MB of them', async () => {
    const storage = createMobileStorage(createIndexedDbArea(dbName));
    // About 200 KB each: 40 of them are past the extension's 5 MB.
    const record = (n: number) => ({
      videoId: String(n).padStart(11, '0'),
      title: 'x'.repeat(200_000),
      channel: '',
      durationMs: 1_000,
      thumbnailUrl: '',
      transcript: {
        segments: [{ id: 'seg_0', startMs: 0, endMs: 1_000, text: 'one' }],
        track: 'asr' as const,
        format: 'srv3' as const,
        lang: 'en',
        fetchedAt: 0,
        parserVersion: 1,
      },
    });

    for (let n = 0; n < 40; n += 1) await storage.putVideo(record(n));

    expect((await storage.getIndex()).videoIds).toHaveLength(40);
    expect(MOBILE_STORAGE_LIMITS.maxVideos).toBe(200);
    expect(MOBILE_STORAGE_LIMITS.maxLessons).toBe(100);
    expect(MOBILE_STORAGE_LIMITS.maxVideoBytes).toBe(30 * 1024 * 1024);
  });

  it('creates the default index and persists settings updates', async () => {
    const area = createIndexedDbArea(dbName);
    const storage = createMobileStorage(area);

    const index = await storage.getIndex();

    expect(index.version).toBe(1);
    expect(index.settings.themeStyle).toBe('notebook');
    expect(index.settings.practiceMode).toBe('watch');

    await storage.updateSettings({ theme: 'dark' });

    expect((await storage.getIndex()).settings.theme).toBe('dark');
  });

  it('surfaces a quota error from the underlying area', async () => {
    const failing = createMobileStorage({
      get: () => Promise.resolve({}),
      set: () => Promise.reject(new Error('quota exceeded')),
      remove: () => Promise.resolve(),
    });

    await expect(
      failing.updateSettings({ theme: 'light' }),
    ).rejects.toThrow(/quota/i);
  });
});
