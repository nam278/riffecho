/**
 * Shared Kitten TTS runtime wrapper.
 *
 * Runs the vendored kitten-tts-2-browser library with ONNX Runtime Web
 * (WASM, one thread, no WebGPU/COOP/COEP). The library code, G2P data and
 * ORT WASM are bundled with the app under `public/kitten-tts/`; the model
 * files come from the IndexedDB store and never touch the network. Returns a
 * base64 WAV (24 kHz mono) so every existing Web Audio playback path works
 * without a second transport. Audio is never persisted.
 */

import { bytesToBase64 } from '../base64';
import {
  KITTEN_TTS_DEFAULT_VOICE,
  KITTEN_TTS_ONNX_FILE,
  resolveKittenTtsVoice,
  type KittenTtsModelFiles,
} from './core';
import type { KittenTtsModelStore } from './model';

export type KittenTtsInstance = {
  readonly sampleRate: number;
  generate: (
    text: string,
    options?: { voice?: string; speed?: number },
  ) => Promise<Float32Array>;
  release?: () => Promise<void>;
};

export type KittenTtsModule = {
  KittenTTS2: {
    load: (options: Record<string, unknown>) => Promise<KittenTtsInstance>;
  };
  encodeWav: (samples: Float32Array, sampleRate: number) => ArrayBuffer;
};

export type KittenTtsEngineErrorKind = 'model-missing' | 'failed';

export class KittenTtsEngineError extends Error {
  readonly kind: KittenTtsEngineErrorKind;

  constructor(kind: KittenTtsEngineErrorKind, message: string = kind) {
    super(message);
    this.name = 'KittenTtsEngineError';
    this.kind = kind;
  }
}

export type KittenTtsEngineDeps = {
  store: Pick<KittenTtsModelStore, 'has' | 'read'>;
  /** Dynamic import of the bundled vendor module. */
  loadLibrary: () => Promise<KittenTtsModule>;
  /** Base URL of the bundled `kitten-tts/` folder (trailing slash optional). */
  assetBase: string;
  /** Test seam for bundled asset requests (ORT/data). */
  fetchImpl?: typeof fetch;
  voice?: string;
  speed?: number;
};

export type KittenTtsAudio = {
  audioBase64: string;
  mimeType: 'audio/wav';
};

function normalizeBase(base: string): string {
  return base.endsWith('/') ? base : `${base}/`;
}

export class KittenTtsEngine {
  private loaded: {
    tts: KittenTtsInstance;
    module: KittenTtsModule;
  } | null = null;
  private loading: Promise<{
    tts: KittenTtsInstance;
    module: KittenTtsModule;
  }> | null = null;
  private queue: Promise<void> = Promise.resolve();

  constructor(private readonly deps: KittenTtsEngineDeps) {}

  private async releaseLoaded(): Promise<void> {
    const loaded = this.loaded;
    this.loaded = null;
    this.loading = null;
    if (loaded !== null) {
      try {
        await loaded.tts.release?.();
      } catch {
        // Already released or not supported.
      }
    }
  }

  private buildFetch(files: KittenTtsModelFiles, modelBase: string) {
    const assetFetch =
      this.deps.fetchImpl ??
      (typeof fetch === 'function' ? fetch.bind(globalThis) : undefined);
    return async (url: string): Promise<Response> => {
      if (url.startsWith(modelBase)) {
        const relative = decodeURIComponent(url.slice(modelBase.length));
        const bytes = files.get(relative);
        if (bytes === undefined) {
          throw new KittenTtsEngineError(
            'model-missing',
            `missing model file ${relative}`,
          );
        }
        return new Response(bytes.slice(0), {
          status: 200,
          headers: { 'content-type': 'application/octet-stream' },
        });
      }
      if (assetFetch === undefined) {
        throw new KittenTtsEngineError('failed', 'fetch unavailable');
      }
      return assetFetch(url);
    };
  }

  private ensureLoaded(): Promise<{
    tts: KittenTtsInstance;
    module: KittenTtsModule;
  }> {
    if (this.loaded !== null) {
      return Promise.resolve(this.loaded);
    }
    if (this.loading !== null) {
      return this.loading;
    }
    const run = (async () => {
      let files: KittenTtsModelFiles | null;
      try {
        files = await this.deps.store.read();
      } catch (error) {
        throw new KittenTtsEngineError(
          'failed',
          error instanceof Error ? error.message : 'model storage failed',
        );
      }
      if (files === null) {
        throw new KittenTtsEngineError('model-missing');
      }
      if (!files.has(KITTEN_TTS_ONNX_FILE)) {
        throw new KittenTtsEngineError('model-missing');
      }
      const base = normalizeBase(this.deps.assetBase);
      const modelBase = `${base}model/`;
      let module: KittenTtsModule;
      let tts: KittenTtsInstance;
      try {
        module = await this.deps.loadLibrary();
        tts = await module.KittenTTS2.load({
          model: 'nano',
          weights: 'int8',
          threads: 1,
          ortBase: `${base}ort/`,
          dataBase: `${base}data/`,
          modelBase,
          cache: false,
          fetch: this.buildFetch(files, modelBase),
        });
      } catch (error) {
        if (error instanceof KittenTtsEngineError) throw error;
        throw new KittenTtsEngineError(
          'failed',
          error instanceof Error ? error.message : 'model load failed',
        );
      }
      const loaded = { tts, module };
      this.loaded = loaded;
      return loaded;
    })();
    this.loading = run;
    void run.catch(() => {
      if (this.loading === run) {
        this.loading = null;
      }
    });
    return run;
  }

  /** True only when the model files exist locally; no load, no network. */
  async isModelReady(): Promise<boolean> {
    try {
      return await this.deps.store.has();
    } catch {
      return false;
    }
  }

  /**
   * Synthesize one utterance. Serialized so taps never interleave model calls.
   * A missing model throws `model-missing`; any other failure `failed`.
   */
  synthesize(
    text: string,
    options: { voice?: string } = {},
  ): Promise<KittenTtsAudio> {
    const input = text.trim();
    if (input.length === 0) {
      return Promise.reject(new KittenTtsEngineError('failed', 'empty text'));
    }
    const run = this.queue.then(async () => {
      // The Settings remove button can clear IndexedDB while the model is
      // still warm; never speak from a model the learner deleted.
      if (this.loaded !== null) {
        let ready = false;
        try {
          ready = await this.deps.store.has();
        } catch {
          ready = false;
        }
        if (!ready) {
          await this.releaseLoaded();
          throw new KittenTtsEngineError('model-missing');
        }
      }
      const { tts, module } = await this.ensureLoaded();
      const voice = resolveKittenTtsVoice(
        options.voice ?? this.deps.voice ?? KITTEN_TTS_DEFAULT_VOICE,
      );
      try {
        const samples = await tts.generate(input, {
          voice,
          speed: this.deps.speed ?? 1,
        });
        const wav = module.encodeWav(samples, tts.sampleRate);
        return {
          audioBase64: bytesToBase64(new Uint8Array(wav)),
          mimeType: 'audio/wav' as const,
        };
      } catch (error) {
        if (error instanceof KittenTtsEngineError) throw error;
        throw new KittenTtsEngineError(
          'failed',
          error instanceof Error ? error.message : 'synthesis failed',
        );
      }
    });
    this.queue = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  async dispose(): Promise<void> {
    await this.queue.catch(() => undefined);
    await this.releaseLoaded();
  }
}
