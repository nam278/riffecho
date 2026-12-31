/**
 * Secure routing storage area (mobile spec §7.5/Appendix B): API keys
 * (`ai:key:*`) live in the device Keychain/Keystore via
 * `capacitor-secure-storage-plugin`; every other record stays in the
 * IndexedDB base area. Mixed key batches split per key. A legacy
 * plaintext key left in the base area by an earlier build is migrated
 * into secure storage on first read (and removed from base) so an
 * upgrade never asks the learner to re-enter a key silently.
 */
import { SecureStoragePlugin as SecureStorage } from 'capacitor-secure-storage-plugin';

import type { StorageAreaLike } from '@riff/lib/storage';

export const AI_KEY_PREFIX = 'ai:key:';

export function isSecureKey(key: string): boolean {
  return key.startsWith(AI_KEY_PREFIX);
}

export type SecureKeyValueStore = {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
  keys(): Promise<string[]>;
};

/** Production store over the Capacitor Keychain/Keystore plugin. */
export const pluginSecureStore: SecureKeyValueStore = {
  get: async (key) => {
    const result = await SecureStorage.get({ key });
    return result.value ?? null;
  },
  set: async (key, value) => {
    await SecureStorage.set({ key, value });
  },
  remove: async (key) => {
    // The plugin rejects a key it does not hold; there is nothing to remove
    // then, and saving a first custom endpoint must not fail over it.
    const { value } = await SecureStorage.keys();
    if (!value?.includes(key)) return;
    await SecureStorage.remove({ key });
  },
  keys: async () => {
    const result = await SecureStorage.keys();
    return result.value ?? [];
  },
};

export type SecureRoutingArea = StorageAreaLike & {
  getBytesInUse(keys?: string | string[] | null): Promise<number>;
};

export function createSecureRoutingArea(
  base: StorageAreaLike,
  secure: SecureKeyValueStore,
): SecureRoutingArea {
  async function readSecureKey(
    key: string,
    baseSnapshot: Record<string, unknown>,
  ): Promise<string | null> {
    let value: string | null = null;
    try {
      value = await secure.get(key);
    } catch {
      value = null;
    }
    if (value !== null && value.length > 0) {
      // Secure hit wins; drop any leftover plaintext copy so a later
      // delete cannot resurrect it through the legacy fallback below.
      const leftover = baseSnapshot[key];
      if (typeof leftover === 'string' && leftover.length > 0) {
        try {
          await base.remove([key]);
        } catch {
          // Best-effort cleanup; the secure value still wins this read.
        }
      }
      return value;
    }
    // Legacy migration: a plaintext key from before secure routing.
    const legacy = baseSnapshot[key];
    if (typeof legacy === 'string' && legacy.length > 0) {
      try {
        await secure.set(key, legacy);
        await base.remove([key]);
      } catch {
        // Migration is best-effort; the legacy value still reads.
      }
      return legacy;
    }
    return value;
  }

  return {
    onChanged: base.onChanged,
    async get(keys) {
      if (keys === undefined || keys === null) {
        const baseAll = await base.get();
        const out: Record<string, unknown> = { ...baseAll };
        // A failing enumeration must surface (#185 review): silently
        // treating it as "no keys" would let wipe-all report success
        // while secure keys survive.
        const secureKeys = await secure.keys();
        for (const key of secureKeys) {
          if (!isSecureKey(key)) continue;
          const value = await readSecureKey(key, baseAll);
          if (value !== null) out[key] = value;
        }
        return out;
      }
      const wanted = Array.isArray(keys) ? keys : [keys];
      const baseKeys = wanted.filter((key) => !isSecureKey(key));
      const secureKeys = wanted.filter(isSecureKey);
      // Read secure keys from base too: a legacy plaintext key may still
      // live there before its first secure read migrates it.
      const baseSnapshot = await base.get(wanted);
      const baseResult: Record<string, unknown> = {};
      for (const key of baseKeys) {
        if (key in baseSnapshot) baseResult[key] = baseSnapshot[key];
      }
      const out: Record<string, unknown> = { ...baseResult };
      for (const key of secureKeys) {
        const value = await readSecureKey(key, baseSnapshot);
        if (value !== null) out[key] = value;
      }
      return out;
    },

    async set(items) {
      const baseItems: Record<string, unknown> = {};
      for (const [key, value] of Object.entries(items)) {
        if (isSecureKey(key)) {
          await secure.set(key, typeof value === 'string' ? value : String(value));
        } else {
          baseItems[key] = value;
        }
      }
      if (Object.keys(baseItems).length > 0) {
        await base.set(baseItems);
      }
    },

    async remove(keys) {
      const wanted = Array.isArray(keys) ? keys : [keys];
      // Remove from BOTH stores: a leftover plaintext copy in base must
      // not resurrect a deleted key on the next secure miss. Attempt
      // every removal, then throw the first failure (#185 review):
      // reporting success while a secure removal failed would resurrect
      // a deleted key (or keep a stale manual key on endpoint change).
      let firstError: unknown = null;
      try {
        await base.remove(wanted);
      } catch (error) {
        firstError = error;
      }
      for (const key of wanted.filter(isSecureKey)) {
        try {
          await secure.remove(key);
        } catch (error) {
          firstError ??= error;
        }
      }
      if (firstError !== null) {
        throw firstError;
      }
    },

    async getBytesInUse(keys) {
      if (base.getBytesInUse === undefined) return 0;
      if (keys === undefined || keys === null) {
        return base.getBytesInUse();
      }
      const wanted = Array.isArray(keys) ? keys : [keys];
      const baseKeys = wanted.filter((key) => !isSecureKey(key));
      if (baseKeys.length === 0) return 0;
      return base.getBytesInUse(baseKeys);
    },
  };
}
