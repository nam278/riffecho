import { beforeEach, describe, expect, it, vi } from 'vitest';

// The real plugin rejects `remove` for a key it does not hold, on iOS and
// Android alike.
const held = new Map<string, string>();
let broken = false;
let stuck = false;
vi.mock('capacitor-secure-storage-plugin', () => ({
  SecureStoragePlugin: {
    keys: async () => {
      if (broken) throw new Error('keychain locked');
      return { value: [...held.keys()] };
    },
    remove: async ({ key }: { key: string }) => {
      if (stuck) throw new Error('keychain delete failed');
      if (!held.delete(key)) throw new Error('Item with given key does not exist');
      return { value: true };
    },
  },
}));

import { pluginSecureStore } from '@/platform/secure-storage';

describe('pluginSecureStore.remove', () => {
  beforeEach(() => {
    held.clear();
    broken = false;
    stuck = false;
  });

  it('has nothing to do for a key that was never saved', async () => {
    await expect(
      pluginSecureStore.remove('ai:key:manual'),
    ).resolves.toBeUndefined();
  });

  it('removes a saved key and leaves the others', async () => {
    held.set('ai:key:manual', 'a').set('ai:key:gemini', 'b');
    await pluginSecureStore.remove('ai:key:manual');
    expect([...held.keys()]).toEqual(['ai:key:gemini']);
  });

  it('still fails when the secure store cannot be read', async () => {
    broken = true;
    await expect(pluginSecureStore.remove('ai:key:manual')).rejects.toThrow(
      'keychain locked',
    );
  });

  it('still fails when a saved key cannot be removed', async () => {
    held.set('ai:key:manual', 'a');
    stuck = true;
    await expect(pluginSecureStore.remove('ai:key:manual')).rejects.toThrow(
      'keychain delete failed',
    );
  });
});
