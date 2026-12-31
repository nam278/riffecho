import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { KITTEN_TTS_FILES } from '@riff/lib/kitten-tts/core';
import {
  KittenTtsModelController,
  createIndexedDbKittenTtsStore,
  type KittenTtsModelStore,
} from '@riff/lib/kitten-tts/model';

afterEach(async () => {
  await createIndexedDbKittenTtsStore().clear();
});

describe('Kitten TTS IndexedDB model store', () => {
  it('round-trips all seven model files and clears them', async () => {
    const store = createIndexedDbKittenTtsStore();
    expect(await store.has()).toBe(false);
    expect(await store.read()).toBeNull();

    const files = new Map(
      KITTEN_TTS_FILES.map((file, index) => [
        file.path,
        new Uint8Array([index + 1, index + 2]).buffer,
      ]),
    );
    await store.write(files);

    expect(await store.has()).toBe(true);
    const read = await store.read();
    expect(read).not.toBeNull();
    expect([...read!.keys()]).toEqual(KITTEN_TTS_FILES.map((f) => f.path));
    expect(Array.from(new Uint8Array(read!.get('config.json')!))).toEqual([1, 2]);

    await store.clear();
    expect(await store.has()).toBe(false);
    expect(await store.read()).toBeNull();
  });

  it('rejects a partial write without leaving a ready meta', async () => {
    const store = createIndexedDbKittenTtsStore();
    const partial = new Map([['config.json', new Uint8Array([1]).buffer]]);
    await expect(store.write(partial)).rejects.toMatchObject({ kind: 'storage' });
    expect(await store.has()).toBe(false);
  });
});

describe('mobile Kitten model controller', () => {
  it('probes, downloads and removes through an injected store', async () => {
    let stored: Map<string, ArrayBuffer> | null = null;
    const store: KittenTtsModelStore = {
      has: async () => stored !== null,
      read: async () => stored,
      write: async (files) => {
        stored = new Map(files);
      },
      clear: async () => {
        stored = null;
      },
    };
    const controller = new KittenTtsModelController({
      store,
      downloadImpl: async ({ store: target }) => {
        await target.write(
          new Map([['config.json', new Uint8Array([1]).buffer]]),
        );
      },
    });
    await controller.probe();
    expect(controller.getSnapshot().status).toBe('missing');
    await controller.download();
    expect(controller.getSnapshot()).toEqual({
      status: 'ready',
      progress: 1,
      error: null,
    });
    await controller.remove();
    expect(controller.getSnapshot()).toEqual({
      status: 'missing',
      progress: 0,
      error: null,
    });
  });

  it('maps a network failure to the user-facing copy', async () => {
    const store: KittenTtsModelStore = {
      has: async () => false,
      read: async () => null,
      write: async () => undefined,
      clear: async () => undefined,
    };
    const controller = new KittenTtsModelController({
      store,
      downloadImpl: vi.fn(async () => {
        throw new Error('offline');
      }),
    });
    await controller.download();
    expect(controller.getSnapshot().status).toBe('error');
    expect(controller.getSnapshot().error).toContain('Không tải được model');
  });
});
