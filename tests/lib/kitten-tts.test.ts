import { createHash } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';

import { base64ToBytes } from '@/lib/base64';
import {
  KITTEN_TTS_DEFAULT_VOICE,
  KITTEN_TTS_DOWNLOAD_BYTES,
  KITTEN_TTS_FILES,
  KITTEN_TTS_MODEL_REVISION,
  KITTEN_TTS_SAMPLE_RATE,
  KittenTtsModelError,
  kittenTtsModelErrorCopy,
  type KittenTtsFileSpec,
  type KittenTtsModelFiles,
} from '@/lib/kitten-tts/core';
import {
  KittenTtsEngine,
  KittenTtsEngineError,
  type KittenTtsModule,
} from '@/lib/kitten-tts/engine';
import {
  KittenTtsModelController,
  downloadKittenTtsModel,
  type KittenTtsModelStore,
} from '@/lib/kitten-tts/model';
import {
  isKittenTtsSynthRequest,
  isKittenTtsSynthResult,
} from '@/lib/kitten-tts/messages';
import { kittenTtsSettingsView } from '@/lib/kitten-tts/view';

function sha256(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}

function memoryStore(files: KittenTtsModelFiles | null = null): {
  store: KittenTtsModelStore;
  saved: () => KittenTtsModelFiles | null;
} {
  let stored = files;
  return {
    saved: () => stored,
    store: {
      has: async () => stored !== null,
      read: async () => stored,
      write: async (next) => {
        stored = next;
      },
      clear: async () => {
        stored = null;
      },
    },
  };
}

function fakeFile(path: string, bytes: Uint8Array): KittenTtsFileSpec {
  return {
    path,
    url: `https://example.test/${path}`,
    bytes: bytes.byteLength,
    sha256: sha256(bytes),
  };
}

describe('Kitten TTS pinned files', () => {
  it('pins the model repository revision and all seven model files', () => {
    expect(KITTEN_TTS_MODEL_REVISION).toBe(
      '0843ae614780b04e4260c91b601e374c4b81250d',
    );
    expect(KITTEN_TTS_FILES.map((file) => file.path)).toEqual([
      'config.json',
      'kitten_tts_2_nano_en.onnx',
      'voices_en.npz',
      'vocab.json',
      'g2p/cmu_misaki_us.json',
      'g2p/g2p_bart_en_us/config.json',
      'g2p/g2p_bart_en_us/model.safetensors',
    ]);
    expect(KITTEN_TTS_FILES.map((file) => file.bytes)).toEqual([
      21_108, 17_364_795, 5_224_846, 1_313, 3_418_388, 1_257, 3_011_692,
    ]);
    expect(KITTEN_TTS_DOWNLOAD_BYTES).toBe(29_043_399);
    for (const file of KITTEN_TTS_FILES) {
      expect(file.url).toContain(KITTEN_TTS_MODEL_REVISION);
      expect(file.url).toMatch(/^https:\/\/huggingface\.co\//);
      expect(file.sha256).toMatch(/^[0-9a-f]{64}$/);
    }
  });

  it('has the documented English defaults and message guards', () => {
    expect(KITTEN_TTS_SAMPLE_RATE).toBe(24_000);
    expect(KITTEN_TTS_DEFAULT_VOICE).toBe('Eleanor');
    expect(kittenTtsModelErrorCopy('checksum')).toContain('không khớp');
    expect(kittenTtsModelErrorCopy('storage')).toContain('dung lượng');

    expect(isKittenTtsSynthRequest({ type: 'KITTEN_TTS_SYNTHESIZE', text: 'a' })).toBe(true);
    expect(isKittenTtsSynthRequest({ type: 'KITTEN_TTS_SYNTHESIZE' })).toBe(false);
    expect(isKittenTtsSynthResult({ ok: true, audioBase64: 'AA==', mimeType: 'audio/wav' })).toBe(true);
    expect(isKittenTtsSynthResult({ ok: true, audioBase64: '', mimeType: 'audio/wav' })).toBe(false);
    expect(isKittenTtsSynthResult({ ok: false, reason: 'unavailable' })).toBe(true);
    expect(isKittenTtsSynthResult({ ok: false, reason: 'other' })).toBe(false);
  });
});

describe('Kitten TTS model download', () => {
  it('downloads every file, verifies length + SHA-256 and stores them', async () => {
    const one = new Uint8Array([1, 2, 3]);
    const two = new Uint8Array([4, 5, 6, 7]);
    const files = [fakeFile('a', one), fakeFile('b', two)];
    const { store, saved } = memoryStore();
    const progress: number[] = [];

    await downloadKittenTtsModel({
      store,
      files,
      subtle: globalThis.crypto.subtle,
      fetchImpl: (async (url: RequestInfo | URL) =>
        new Response(String(url).endsWith('/a') ? one : two, {
          status: 200,
        })) as unknown as typeof fetch,
      onProgress: (loaded, total) => progress.push(loaded / total),
    });

    const result = saved();
    expect(result).not.toBeNull();
    expect(Array.from(new Uint8Array(result!.get('a')!))).toEqual([1, 2, 3]);
    expect(Array.from(new Uint8Array(result!.get('b')!))).toEqual([4, 5, 6, 7]);
    expect(progress[progress.length - 1]).toBe(1);
  });

  it('rejects a byte-length or hash mismatch without touching the old model', async () => {
    const one = new Uint8Array([1, 2, 3]);
    const old = new Map([['old', new Uint8Array([9]).buffer]]);
    const { store, saved } = memoryStore(old);
    await expect(
      downloadKittenTtsModel({
        store,
        files: [fakeFile('a', one)],
        subtle: globalThis.crypto.subtle,
        fetchImpl: (async () =>
          new Response(new Uint8Array([1, 2]), { status: 200 })) as unknown as typeof fetch,
      }),
    ).rejects.toMatchObject({ kind: 'checksum' });
    expect(saved()).toBe(old);
  });

  it('maps checksum, network and storage failures to copy', async () => {
    const bytes = new Uint8Array([1]);
    const { store } = memoryStore();
    await expect(
      downloadKittenTtsModel({
        store,
        files: [fakeFile('a', bytes)],
        subtle: globalThis.crypto.subtle,
        fetchImpl: (async () => new Response(null, { status: 500 })) as unknown as typeof fetch,
      }),
    ).rejects.toMatchObject({ kind: 'network' });

    const failingStore: KittenTtsModelStore = {
      has: async () => false,
      read: async () => null,
      write: async () => {
        throw new KittenTtsModelError('storage');
      },
      clear: async () => undefined,
    };
    await expect(
      downloadKittenTtsModel({
        store: failingStore,
        files: [fakeFile('a', bytes)],
        subtle: globalThis.crypto.subtle,
        fetchImpl: (async () =>
          new Response(bytes, { status: 200 })) as unknown as typeof fetch,
      }),
    ).rejects.toMatchObject({ kind: 'storage' });
  });
});

describe('KittenTtsModelController', () => {
  it('probes local storage without downloading', async () => {
    const { store } = memoryStore();
    const fetchImpl = vi.fn();
    const controller = new KittenTtsModelController({
      store,
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    await controller.probe();
    expect(controller.getSnapshot()).toEqual({
      status: 'missing',
      progress: 0,
      error: null,
    });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('downloads, becomes ready and removes the model', async () => {
    const bytes = new Uint8Array([1, 2, 3]);
    const { store, saved } = memoryStore();
    const controller = new KittenTtsModelController({
      store,
      files: [fakeFile('a', bytes)],
      subtle: globalThis.crypto.subtle,
      fetchImpl: (async () => new Response(bytes, { status: 200 })) as unknown as typeof fetch,
    });
    const seen: string[] = [];
    controller.subscribe(() => seen.push(controller.getSnapshot().status));

    await controller.download();
    expect(controller.getSnapshot()).toEqual({
      status: 'ready',
      progress: 1,
      error: null,
    });
    expect(seen).toContain('downloading');
    expect(saved()).not.toBeNull();

    await controller.remove();
    expect(controller.getSnapshot()).toEqual({
      status: 'missing',
      progress: 0,
      error: null,
    });
    expect(saved()).toBeNull();
  });

  it('surfaces an error state when download fails', async () => {
    const { store } = memoryStore();
    const controller = new KittenTtsModelController({
      store,
      files: [fakeFile('a', new Uint8Array([1]))],
      subtle: globalThis.crypto.subtle,
      fetchImpl: (async () => {
        throw new TypeError('offline');
      }) as unknown as typeof fetch,
    });
    await controller.download();
    expect(controller.getSnapshot().status).toBe('error');
    expect(controller.getSnapshot().error).toContain('Không tải được model');
  });
});

describe('KittenTtsEngine', () => {
  const MODEL_FILE = 'kitten_tts_2_nano_en.onnx';

  function fakeFiles(): Map<string, ArrayBuffer> {
    return new Map([
      [
        MODEL_FILE,
        new Uint8Array([7, 8, 9]).buffer,
      ],
      ['config.json', new Uint8Array([1]).buffer],
    ]);
  }

  function fakeModule(captured: { options?: Record<string, unknown> }): {
    module: KittenTtsModule;
    generate: ReturnType<typeof vi.fn>;
    release: ReturnType<typeof vi.fn>;
  } {
    const generate = vi.fn(async () => new Float32Array([0.25, -0.25]));
    const release = vi.fn(async () => undefined);
    const module: KittenTtsModule = {
      KittenTTS2: {
        load: vi.fn(async (options: Record<string, unknown>) => {
          captured.options = options;
          return { sampleRate: 24_000, generate, release };
        }),
      },
      encodeWav: vi.fn((samples: Float32Array, rate: number) =>
        new Uint8Array([rate & 0xff, samples.length, samples[0] === 0.25 ? 1 : 0])
          .buffer,
      ),
    };
    return { module, generate, release };
  }

  it('loads from bundled assets and serves model bytes locally (no model network)', async () => {
    const { store } = memoryStore(fakeFiles());
    const captured: { options?: Record<string, unknown> } = {};
    const { module, generate } = fakeModule(captured);
    const fetchImpl = vi.fn(async (_url: RequestInfo | URL) => new Response('bundled', { status: 200 }));
    const engine = new KittenTtsEngine({
      store,
      loadLibrary: async () => module,
      assetBase: 'https://example.test/kitten-tts',
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });

    const audio = await engine.synthesize('  Hello there.  ');
    expect(generate).toHaveBeenCalledWith('Hello there.', {
      voice: 'Eleanor',
      speed: 1,
    });
    expect(audio).toEqual({
      audioBase64: 'wAIB',
      mimeType: 'audio/wav',
    });
    expect(Array.from(base64ToBytes(audio.audioBase64))).toEqual([0xc0, 0x02, 0x01]);

    const options = captured.options!;
    expect(options).toMatchObject({
      model: 'nano',
      weights: 'int8',
      threads: 1,
      ortBase: 'https://example.test/kitten-tts/ort/',
      dataBase: 'https://example.test/kitten-tts/data/',
      modelBase: 'https://example.test/kitten-tts/model/',
      cache: false,
    });
    const customFetch = options.fetch as (url: string) => Promise<Response>;
    const modelResponse = await customFetch(
      'https://example.test/kitten-tts/model/kitten_tts_2_nano_en.onnx',
    );
    expect(Array.from(new Uint8Array(await modelResponse.arrayBuffer()))).toEqual([
      7, 8, 9,
    ]);
    await customFetch('https://example.test/kitten-tts/data/misaki/x.json');
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(fetchImpl.mock.calls[0]?.[0]).toBe(
      'https://example.test/kitten-tts/data/misaki/x.json',
    );
  });

  it('rejects with model-missing without loading when no model is stored', async () => {
    const { store } = memoryStore();
    const loadLibrary = vi.fn();
    const engine = new KittenTtsEngine({
      store,
      loadLibrary,
      assetBase: 'https://example.test/kitten-tts/',
    });
    await expect(engine.synthesize('hello')).rejects.toMatchObject({
      kind: 'model-missing',
    });
    await expect(engine.isModelReady()).resolves.toBe(false);
    expect(loadLibrary).not.toHaveBeenCalled();
  });

  it('releases a warm model after the learner removes it and serializes calls', async () => {
    const { store, saved } = memoryStore(fakeFiles());
    const captured: { options?: Record<string, unknown> } = {};
    const { module, generate, release } = fakeModule(captured);
    const engine = new KittenTtsEngine({
      store,
      loadLibrary: async () => module,
      assetBase: 'https://example.test/kitten-tts/',
    });

    await engine.synthesize('one');
    expect(await engine.isModelReady()).toBe(true);
    expect(generate).toHaveBeenCalledTimes(1);

    await engine.synthesize('two');
    expect(generate).toHaveBeenCalledTimes(2);

    await store.clear();
    expect(saved()).toBeNull();
    await expect(engine.synthesize('three')).rejects.toMatchObject({
      kind: 'model-missing',
    });
    expect(release).toHaveBeenCalledTimes(1);
  });

  it('maps load failures to failed and drops the rejected load promise', async () => {
    const { store } = memoryStore(fakeFiles());
    const loadLibrary = vi
      .fn<() => Promise<KittenTtsModule>>()
      .mockRejectedValueOnce(new Error('boom'));
    const engine = new KittenTtsEngine({
      store,
      loadLibrary,
      assetBase: 'https://example.test/kitten-tts/',
    });
    await expect(engine.synthesize('hi')).rejects.toBeInstanceOf(
      KittenTtsEngineError,
    );
    await expect(engine.synthesize('hi')).rejects.toMatchObject({
      kind: 'failed',
    });
    expect(loadLibrary).toHaveBeenCalledTimes(2);
  });
});

describe('kittenTtsSettingsView', () => {
  it('shows download and remove affordances for each model state', () => {
    const missing = kittenTtsSettingsView({
      status: 'missing',
      progress: 0,
      error: null,
    });
    expect(missing.badge).toBe('Chưa tải model');
    expect(missing.showDownload).toBe(true);
    expect(missing.showRemove).toBe(false);
    expect(missing.showProgress).toBe(false);

    const downloading = kittenTtsSettingsView({
      status: 'downloading',
      progress: 0.42,
      error: null,
    });
    expect(downloading.badge).toBe('Đang tải 42%');
    expect(downloading.showProgress).toBe(true);
    expect(downloading.showDownload).toBe(false);

    const ready = kittenTtsSettingsView({
      status: 'ready',
      progress: 1,
      error: null,
    });
    expect(ready.badge).toBe('Đã có model');
    expect(ready.showRemove).toBe(true);
    expect(ready.showDownload).toBe(false);

    const failed = kittenTtsSettingsView({
      status: 'error',
      progress: 0,
      error: 'Lỗi mạng',
    });
    expect(failed.downloadLabel).toBe('Thử lại tải model');
    expect(failed.error).toBe('Lỗi mạng');
  });
});
