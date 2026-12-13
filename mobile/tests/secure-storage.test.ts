import { describe, expect, it, vi } from 'vitest';

import type { StorageAreaLike } from '@riff/lib/storage';

import {
  createSecureRoutingArea,
  isSecureKey,
  type SecureKeyValueStore,
} from '@/platform/secure-storage';

function fakeBase(initial: Record<string, unknown> = {}) {
  const data = { ...initial };
  const area: StorageAreaLike = {
    get: async (keys) => {
      if (keys === undefined || keys === null) return { ...data };
      const out: Record<string, unknown> = {};
      for (const key of keys) if (key in data) out[key] = data[key];
      return out;
    },
    set: async (items) => {
      Object.assign(data, items);
    },
    remove: async (keys) => {
      for (const key of keys) delete data[key];
    },
    getBytesInUse: async () => 4242,
  };
  return { area, data };
}

function fakeSecure(initial: Record<string, string> = {}): SecureKeyValueStore & {
  data: Map<string, string>;
} {
  const data = new Map(Object.entries(initial));
  return {
    data,
    get: async (key) => data.get(key) ?? null,
    set: async (key, value) => {
      data.set(key, value);
    },
    remove: async (key) => {
      data.delete(key);
    },
    keys: async () => [...data.keys()],
  };
}

describe('isSecureKey', () => {
  it('routes only ai:key:* to secure storage', () => {
    expect(isSecureKey('ai:key:gemini')).toBe(true);
    expect(isSecureKey('ai:key:manual')).toBe(true);
    expect(isSecureKey('index')).toBe(false);
    expect(isSecureKey('mobile:vi:abc')).toBe(false);
    expect(isSecureKey('ai-translation:abc')).toBe(false);
  });
});

describe('createSecureRoutingArea', () => {
  it('writes ai:key:* only to secure storage and everything else to base', async () => {
    const base = fakeBase();
    const secure = fakeSecure();
    const area = createSecureRoutingArea(base.area, secure);

    await area.set({
      'ai:key:gemini': 'secret-1',
      index: { version: 1 },
      'mobile:vi:abc': { version: 1 },
    });

    expect(secure.data.get('ai:key:gemini')).toBe('secret-1');
    expect(base.data).toEqual({
      index: { version: 1 },
      'mobile:vi:abc': { version: 1 },
    });
    await expect(area.get(['ai:key:gemini', 'index'])).resolves.toEqual({
      'ai:key:gemini': 'secret-1',
      index: { version: 1 },
    });
  });

  it('get() with no keys merges base and secure entries (wipe-all enumerates both)', async () => {
    const base = fakeBase({ index: { version: 1 } });
    const secure = fakeSecure({ 'ai:key:gemini': 'secret-1' });
    const area = createSecureRoutingArea(base.area, secure);

    await expect(area.get()).resolves.toEqual({
      index: { version: 1 },
      'ai:key:gemini': 'secret-1',
    });
  });

  it('remove splits across both stores', async () => {
    const base = fakeBase({ index: { version: 1 }, 'video:a': {} });
    const secure = fakeSecure({ 'ai:key:gemini': 'secret-1' });
    const area = createSecureRoutingArea(base.area, secure);

    await area.remove(['ai:key:gemini', 'video:a']);

    expect(secure.data.size).toBe(0);
    expect(base.data).toEqual({ index: { version: 1 } });
  });

  it('migrates a legacy plaintext key from base on first secure miss', async () => {
    const base = fakeBase({ 'ai:key:gemini': 'legacy-secret' });
    const secure = fakeSecure();
    const area = createSecureRoutingArea(base.area, secure);

    await expect(area.get(['ai:key:gemini'])).resolves.toEqual({
      'ai:key:gemini': 'legacy-secret',
    });
    expect(secure.data.get('ai:key:gemini')).toBe('legacy-secret');
    expect(base.data).toEqual({});
  });

  it('secure value wins over a leftover base value and cleans the leftover', async () => {
    const base = fakeBase({ 'ai:key:gemini': 'legacy-secret' });
    const secure = fakeSecure({ 'ai:key:gemini': 'new-secret' });
    const area = createSecureRoutingArea(base.area, secure);

    await expect(area.get(['ai:key:gemini'])).resolves.toEqual({
      'ai:key:gemini': 'new-secret',
    });
    expect(base.data).toEqual({});
  });

  it('a deleted key does not resurrect from a leftover base copy', async () => {
    const base = fakeBase({ 'ai:key:gemini': 'legacy-secret', index: { version: 1 } });
    const secure = fakeSecure({ 'ai:key:gemini': 'new-secret' });
    const area = createSecureRoutingArea(base.area, secure);

    await area.remove(['ai:key:gemini']);

    expect(secure.data.size).toBe(0);
    expect(base.data).toEqual({ index: { version: 1 } });
    await expect(area.get(['ai:key:gemini'])).resolves.toEqual({});
    // And the secure store was not repopulated by a migration.
    expect(secure.data.size).toBe(0);
  });

  it('missing secure key resolves to no entry (storage reads null)', async () => {
    const area = createSecureRoutingArea(fakeBase().area, fakeSecure());
    await expect(area.get(['ai:key:gemini'])).resolves.toEqual({});
  });

  it('getBytesInUse delegates to base (secure bytes are not counted)', async () => {
    const area = createSecureRoutingArea(fakeBase().area, fakeSecure());
    await expect(area.getBytesInUse?.()).resolves.toBe(4242);
  });

  it('a failing secure read on one key does not break base reads', async () => {
    const base = fakeBase({ index: { version: 1 } });
    const secure = fakeSecure({ 'ai:key:gemini': 'secret-1' });
    secure.get = vi.fn(async () => {
      throw new Error('keychain locked');
    });
    const area = createSecureRoutingArea(base.area, secure);

    // The ai:key read actually fails here and resolves to no entry,
    // while the base read still succeeds (#185 review: the old test
    // never invoked secure.get).
    await expect(area.get(['ai:key:gemini', 'index'])).resolves.toEqual({
      index: { version: 1 },
    });
  });

  it('a failing secure removal surfaces instead of silently resurrecting', async () => {
    const base = fakeBase({ 'ai:key:gemini': 'legacy-secret' });
    const secure = fakeSecure({ 'ai:key:gemini': 'secret-1' });
    secure.remove = vi.fn(async () => {
      throw new Error('keychain remove failed');
    });
    const area = createSecureRoutingArea(base.area, secure);

    await expect(area.remove(['ai:key:gemini'])).rejects.toThrow(
      'keychain remove failed',
    );
    // Base removal was still attempted before the failure surfaced.
    expect(base.data).toEqual({});
  });

  it('remove attempts every secure key before throwing the first failure', async () => {
    const secure = fakeSecure({
      'ai:key:gemini': 'secret-1',
      'ai:key:manual': 'secret-2',
    });
    const realRemove = secure.remove;
    secure.remove = vi.fn(async (key: string) => {
      if (key === 'ai:key:gemini') throw new Error('first failed');
      return realRemove(key);
    });
    const area = createSecureRoutingArea(fakeBase().area, secure);

    await expect(
      area.remove(['ai:key:gemini', 'ai:key:manual']),
    ).rejects.toThrow('first failed');
    expect(secure.data.has('ai:key:manual')).toBe(false);
  });

  it('a failing secure enumeration surfaces on the no-keys get (wipe-all)', async () => {
    const secure = fakeSecure({ 'ai:key:gemini': 'secret-1' });
    secure.keys = vi.fn(async () => {
      throw new Error('keychain unavailable');
    });
    const area = createSecureRoutingArea(fakeBase().area, secure);

    await expect(area.get()).rejects.toThrow('keychain unavailable');
  });
});
