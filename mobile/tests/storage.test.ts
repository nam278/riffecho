import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  createIndexedDbArea,
  createMobileStorage,
} from '@/platform/storage';

let dbName: string;

beforeEach(() => {
  dbName = `riffecho-test-${crypto.randomUUID()}`;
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

  it('reports the serialized byte size of the requested keys', async () => {
    const area = createIndexedDbArea(dbName);
    await area.set({ a: 'abc', b: 'def' });

    const bytes = await area.getBytesInUse('a');

    expect(bytes).toBeGreaterThan(0);
    expect(bytes).toBeLessThan((await area.getBytesInUse()) ?? 0);
  });
});

describe('createMobileStorage', () => {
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
    const area = createIndexedDbArea(dbName);
    const storage = createMobileStorage(area);
    await storage.getIndex();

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
