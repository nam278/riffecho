import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';

import { createIndexedDbTinyasrStore } from '@riff/lib/tinyasr/model';

afterEach(async () => {
  await createIndexedDbTinyasrStore().clear();
});

describe('TinyASR IndexedDB model store', () => {
  it('is empty until written, reads the exact compressed bytes back, and clears', async () => {
    const store = createIndexedDbTinyasrStore();
    expect(await store.has()).toBe(false);
    expect(await store.read()).toBeNull();

    const asr = new Uint8Array([1, 2, 3, 4]).buffer;
    const vad = new Uint8Array([5, 6]).buffer;
    await store.write({ asr, vad });

    expect(await store.has()).toBe(true);
    const read = await store.read();
    expect(read).not.toBeNull();
    expect(Array.from(new Uint8Array(read!.asr))).toEqual([1, 2, 3, 4]);
    expect(Array.from(new Uint8Array(read!.vad))).toEqual([5, 6]);

    await store.clear();
    expect(await store.has()).toBe(false);
    expect(await store.read()).toBeNull();
  });
});
