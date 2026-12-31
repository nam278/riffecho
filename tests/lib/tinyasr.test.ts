import { createHash } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';

import { resolveLiveTranscriptEngine } from '@/lib/live-transcribe';
import {
  TINYASR_DOWNLOAD_BYTES,
  TINYASR_FILES,
  TINYASR_SOURCE_COMMIT,
  TinyasrModelError,
  applyTinyasrEvents,
  createTinyasrTranscriptState,
  parseTinyasrEvents,
  tinyasrTranscriptParts,
  tinyasrTranscriptText,
  tinyasrWordsText,
  type TinyasrFileSpec,
} from '@/lib/tinyasr/core';
import {
  TinyasrEngine,
  TinyasrEngineError,
  tinyasrEngineErrorMessage,
} from '@/lib/tinyasr/engine';
import {
  TinyasrModelController,
  downloadTinyasrModel,
  type TinyasrModelStore,
} from '@/lib/tinyasr/model';
import { tinyasrSettingsView } from '@/lib/tinyasr/view';

function sha256(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}

function fakeFile(name: string, bytes: Uint8Array): TinyasrFileSpec {
  return {
    id: name === 'asr' ? 'asr' : 'vad',
    name,
    url: `https://example.test/${name}`,
    bytes: bytes.byteLength,
    sha256: sha256(bytes),
  };
}

function memoryStore(initial: { asr: ArrayBuffer; vad: ArrayBuffer } | null = null): {
  store: TinyasrModelStore;
  saved: () => { asr: ArrayBuffer; vad: ArrayBuffer } | null;
} {
  let stored = initial;
  return {
    saved: () => stored,
    store: {
      has: async () => stored !== null,
      read: async () => stored,
      write: async (model) => {
        stored = model;
      },
      clear: async () => {
        stored = null;
      },
    },
  };
}

describe('TinyASR pinned files', () => {
  it('pins the upstream commit and exact compressed sizes', () => {
    expect(TINYASR_SOURCE_COMMIT).toBe(
      'c2e03f26442ab2e4b9e14c3919a85eede2f86d84',
    );
    expect(TINYASR_FILES.map((file) => file.name)).toEqual([
      'en-ru-uk.tzf.gz',
      'silero_vad.onnx.gz',
    ]);
    expect(TINYASR_FILES.map((file) => file.bytes)).toEqual([
      33_400_935, 1_936_861,
    ]);
    expect(TINYASR_DOWNLOAD_BYTES).toBe(35_337_796);
    for (const file of TINYASR_FILES) {
      expect(file.url).toContain(TINYASR_SOURCE_COMMIT);
      expect(file.url).toMatch(/^https:\/\/raw\.githubusercontent\.com\//);
      expect(file.sha256).toMatch(/^[0-9a-f]{64}$/);
    }
  });
});

describe('TinyASR transcript events', () => {
  it('folds commit, replace, partial and end-of-utterance events', () => {
    let state = createTinyasrTranscriptState();
    state = applyTinyasrEvents(
      state,
      parseTinyasrEvents([
        { type: 'partial', open: [{ text: 'hel' }], tail: [{ text: 'lo' }] },
      ]),
    );
    expect(tinyasrTranscriptParts(state)).toEqual({
      finals: [],
      interim: 'hel lo',
      text: 'hel lo',
    });

    state = applyTinyasrEvents(
      state,
      parseTinyasrEvents([
        { type: 'commit', words: [{ text: 'Hello' }, { text: 'world' }] },
      ]),
    );
    expect(tinyasrTranscriptParts(state)).toEqual({
      finals: ['Hello world'],
      interim: '',
      text: 'Hello world',
    });

    state = applyTinyasrEvents(
      state,
      parseTinyasrEvents([
        { type: 'partial', open: [{ text: 'again' }], tail: [] },
        { type: 'eou' },
      ]),
    );
    expect(tinyasrTranscriptText(state)).toBe('Hello world again');

    state = applyTinyasrEvents(
      state,
      parseTinyasrEvents([
        { type: 'replace', words: [{ text: 'Hello' }, { text: 'there' }] },
      ]),
    );
    expect(tinyasrTranscriptParts(state)).toEqual({
      finals: ['Hello there'],
      interim: '',
      text: 'Hello there',
    });
  });

  it('respects the join flag between words, partials and finals', () => {
    expect(
      tinyasrWordsText([
        { text: 'I' },
        { text: "'m" , join: true },
        { text: 'ok' },
      ]),
    ).toBe("I'm ok");
    const state = applyTinyasrEvents(createTinyasrTranscriptState(), [
      { type: 'commit', words: [{ text: 'I' }] },
      { type: 'partial', open: [{ text: "'m", join: true }], tail: [] },
    ]);
    expect(tinyasrTranscriptText(state)).toBe("I'm");
  });

  it('drops malformed events and words instead of throwing', () => {
    expect(
      parseTinyasrEvents([
        null,
        { type: 'unknown' },
        { type: 'commit', words: [null, { text: '' }, { text: 2 }, { text: 'ok' }] },
        { type: 'partial', open: 'nope', tail: [{ text: 'x' }] },
        'garbage',
      ]),
    ).toEqual([
      { type: 'commit', words: [{ text: 'ok' }] },
      { type: 'partial', open: [], tail: [{ text: 'x' }] },
    ]);
    expect(parseTinyasrEvents('bad')).toEqual([]);
    expect(applyTinyasrEvents(createTinyasrTranscriptState(), [])).toEqual({
      finals: [],
      open: [],
      tail: [],
    });
  });
});

describe('TinyASR model download', () => {
  it('downloads both files, verifies SHA-256 and reports byte progress', async () => {
    const asr = new Uint8Array([1, 2, 3, 4]);
    const vad = new Uint8Array([5, 6, 7]);
    const asrFile = fakeFile('asr', asr);
    const vadFile = fakeFile('vad', vad);
    const files = [asrFile, vadFile];
    const { store, saved } = memoryStore();
    const bodies = new Map([
      [asrFile.url, asr],
      [vadFile.url, vad],
    ]);
    const progress: Array<[number, number]> = [];
    const fetchImpl = vi.fn(async (url: RequestInfo | URL) => {
      const body = bodies.get(String(url));
      if (body === undefined) return new Response(null, { status: 404 });
      return new Response(body, { status: 200 });
    });

    await downloadTinyasrModel({
      store,
      files,
      fetchImpl: fetchImpl as unknown as typeof fetch,
      subtle: globalThis.crypto.subtle,
      onProgress: (loaded, total) => progress.push([loaded, total]),
    });

    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(progress.at(-1)).toEqual([7, 7]);
    expect(progress[0]).toEqual([4, 7]);
    const model = saved();
    expect(model).not.toBeNull();
    if (model === null) throw new Error('expected saved model');
    expect(Array.from(new Uint8Array(model.asr))).toEqual([1, 2, 3, 4]);
    expect(Array.from(new Uint8Array(model.vad))).toEqual([5, 6, 7]);
  });

  it('rejects a checksum mismatch and leaves the previous model intact', async () => {
    const asr = new Uint8Array([1, 2, 3]);
    const vad = new Uint8Array([4]);
    const files = [
      fakeFile('asr', asr),
      { ...fakeFile('vad', vad), sha256: '0'.repeat(64) },
    ];
    const previous = {
      asr: new Uint8Array([9]).buffer,
      vad: new Uint8Array([8]).buffer,
    };
    const { store, saved } = memoryStore(previous);
    const fetchImpl = (async (url: RequestInfo | URL) =>
      new Response(
        String(url).endsWith('asr') ? asr : vad,
        { status: 200 },
      )) as unknown as typeof fetch;

    await expect(
      downloadTinyasrModel({
        store,
        files,
        fetchImpl,
        subtle: globalThis.crypto.subtle,
      }),
    ).rejects.toMatchObject({ kind: 'checksum' });
    expect(saved()).toBe(previous);
  });

  it('reports an HTTP failure as a network error', async () => {
    const { store } = memoryStore();
    const fetchImpl = (async () =>
      new Response(null, { status: 500 })) as unknown as typeof fetch;
    await expect(
      downloadTinyasrModel({
        store,
        files: [fakeFile('asr', new Uint8Array([1]))],
        fetchImpl,
        subtle: globalThis.crypto.subtle,
      }),
    ).rejects.toMatchObject({ kind: 'network' });
  });
});

describe('TinyasrModelController', () => {
  it('probes local storage without downloading', async () => {
    const { store } = memoryStore();
    const fetchImpl = vi.fn();
    const controller = new TinyasrModelController({
      store,
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    expect(controller.getSnapshot()).toEqual({
      status: 'checking',
      progress: 0,
      error: null,
    });
    await controller.probe();
    expect(controller.getSnapshot()).toEqual({
      status: 'missing',
      progress: 0,
      error: null,
    });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('asks permission before downloading and surfaces a denial', async () => {
    const { store } = memoryStore();
    const fetchImpl = vi.fn();
    const ensurePermission = vi.fn(async () => false);
    const controller = new TinyasrModelController({
      store,
      ensurePermission,
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    await controller.download();
    expect(ensurePermission).toHaveBeenCalledTimes(1);
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(controller.getSnapshot()).toMatchObject({
      status: 'error',
      error: 'Cần quyền tải model TinyASR từ raw.githubusercontent.com.',
    });
  });

  it('reaches ready after a successful download, then clears on remove', async () => {
    const asr = new Uint8Array([1, 2, 3]);
    const vad = new Uint8Array([4, 5]);
    const files = [fakeFile('asr', asr), fakeFile('vad', vad)];
    const { store, saved } = memoryStore();
    const fetchImpl = (async (url: RequestInfo | URL) =>
      new Response(String(url).endsWith('asr') ? asr : vad, {
        status: 200,
      })) as unknown as typeof fetch;
    const controller = new TinyasrModelController({
      store,
      files,
      fetchImpl,
      subtle: globalThis.crypto.subtle,
      ensurePermission: async () => true,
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
});

describe('resolveLiveTranscriptEngine and settings view', () => {
  it('gives Gemini priority over TinyASR and TinyASR over the system engine', () => {
    expect(
      resolveLiveTranscriptEngine({ preferAi: false, tinyasr: false }),
    ).toBe('device');
    expect(
      resolveLiveTranscriptEngine({ preferAi: false, tinyasr: true }),
    ).toBe('tinyasr');
    expect(
      resolveLiveTranscriptEngine({ preferAi: true, tinyasr: false }),
    ).toBe('gemini');
    expect(
      resolveLiveTranscriptEngine({ preferAi: true, tinyasr: true }),
    ).toBe('gemini');
  });

  it('shows the optional engine card states', () => {
    const missing = tinyasrSettingsView({
      preferAi: false,
      enabled: false,
      model: { status: 'missing', progress: 0, error: null },
    });
    expect(missing.badge).toBe('Chưa tải model');
    expect(missing.showDownload).toBe(true);
    expect(missing.showProgress).toBe(false);
    expect(missing.toggleDisabled).toBe(false);

    const downloading = tinyasrSettingsView({
      preferAi: false,
      enabled: true,
      model: { status: 'downloading', progress: 0.42, error: null },
    });
    expect(downloading.badge).toBe('Đang tải 42%');
    expect(downloading.showProgress).toBe(true);
    expect(downloading.showDownload).toBe(false);

    const ready = tinyasrSettingsView({
      preferAi: false,
      enabled: true,
      model: { status: 'ready', progress: 1, error: null },
    });
    expect(ready.badge).toBe('Đã có model');
    expect(ready.showRemove).toBe(true);

    const failed = tinyasrSettingsView({
      preferAi: false,
      enabled: true,
      model: { status: 'error', progress: 0, error: 'Lỗi mạng' },
    });
    expect(failed.error).toBe('Lỗi mạng');
    expect(failed.downloadLabel).toBe('Thử lại tải model');

    const gemini = tinyasrSettingsView({
      preferAi: true,
      enabled: true,
      model: { status: 'ready', progress: 1, error: null },
    });
    expect(gemini.toggleDisabled).toBe(true);
    expect(gemini.toggleHint).toContain('Ưu tiên AI');
  });
});

class FakeWorker {
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onerror: ((event: { message?: string }) => void) | null = null;
  onmessageerror: (() => void) | null = null;
  sent: unknown[] = [];
  terminated = false;
  postMessage(message: unknown): void {
    this.sent.push(message);
    const type = (message as { type: string }).type;
    queueMicrotask(() => {
      const reply = (data: unknown) => this.onmessage?.({ data });
      if (type === 'init') reply({ type: 'ready' });
      if (type === 'load') reply({ type: 'loaded' });
      if (type === 'start') reply({ type: 'started' });
      if (type === 'audio') reply({ type: 'events', raw: [] });
      if (type === 'stop') {
        reply({
          type: 'stopped',
          raw: [{ type: 'commit', words: [{ text: 'Hello' }, { text: 'world' }] }],
        });
      }
      if (type === 'cancel') reply({ type: 'cancelled' });
    });
  }
  terminate(): void {
    this.terminated = true;
  }
}

describe('TinyasrEngine', () => {
  function setup(options: { model?: boolean; captureFails?: boolean } = {}) {
    const worker = new FakeWorker();
    let chunk: ((pcm: ArrayBuffer) => void) | null = null;
    const stopCapture = vi.fn();
    const engine = new TinyasrEngine({
      getModel: async () =>
        options.model === false
          ? null
          : {
              asr: new ArrayBuffer(4),
              vad: new ArrayBuffer(2),
            },
      workletUrl: '/worklet.js',
      wasmUrl: '/tinyasr.wasm',
      createAudioContext: () => {
        throw new Error('unused');
      },
      createWorker: () => worker as unknown as Worker,
      startCapture: async (_stream, onChunk) => {
        if (options.captureFails === true) {
          throw new Error('no mic');
        }
        chunk = onChunk;
        return { stop: stopCapture };
      },
    });
    return { engine, worker, stopCapture, emit: (pcm: ArrayBuffer) => chunk?.(pcm) };
  }

  it('loads the model once, queues early chunks, streams PCM and settles text', async () => {
    const { engine, worker, emit } = setup();
    const parts: string[] = [];
    const take = engine.startTake({} as MediaStream, {
      onUpdate: (next) => parts.push(next.text),
      onError: vi.fn(),
    });
    emit(new Int16Array([1, 2, 3]).buffer);
    await take.ready;
    // The post-ready audio chunk is sent to the worker.
    const audio = worker.sent.find(
      (m) => (m as { type: string }).type === 'audio',
    ) as { type: 'audio'; pcm: ArrayBuffer } | undefined;
    expect(audio?.pcm.byteLength).toBe(6);
    expect(worker.sent.filter((m) => (m as { type: string }).type === 'load')).toHaveLength(1);

    await expect(take.stop()).resolves.toBe('Hello world');
    expect(parts.at(-1)).toBe('Hello world');
    expect(worker.sent.filter((m) => (m as { type: string }).type === 'stop')).toHaveLength(1);
    engine.dispose();
    expect(worker.terminated).toBe(true);
  });

  it('reports a missing model without touching capture afterwards', async () => {
    const { engine, stopCapture } = setup({ model: false });
    const take = engine.startTake({} as MediaStream, {
      onUpdate: vi.fn(),
      onError: vi.fn(),
    });
    await expect(take.ready).rejects.toMatchObject({ kind: 'model-missing' });
    await expect(take.stop()).resolves.toBe('');
    expect(stopCapture).toHaveBeenCalledTimes(1);
    const error = new TinyasrEngineError('model-missing');
    expect(tinyasrEngineErrorMessage(error)).toContain('chưa có model');
  });

  it('maps capture errors to the capture copy', async () => {
    const { engine } = setup({ captureFails: true });
    const take = engine.startTake({} as MediaStream, {
      onUpdate: vi.fn(),
      onError: vi.fn(),
    });
    await expect(take.ready).rejects.toMatchObject({ kind: 'capture' });
    expect(
      tinyasrEngineErrorMessage(new TinyasrEngineError('capture')),
    ).toContain('chưa khởi động được');
    engine.dispose();
  });
});
