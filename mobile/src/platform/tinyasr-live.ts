/**
 * TinyASR on-device engine for **Máy nghe** on mobile (optional third engine,
 * default off): reuses the shared WASM worker + relocated 16 kHz AudioWorklet
 * pipeline. No audio or transcript leaves the device or is persisted.
 */
import {
  TinyasrEngine,
  tinyasrEngineErrorMessage,
  type TinyasrTake,
} from '@riff/lib/tinyasr/engine';
import { createIndexedDbTinyasrStore } from '@riff/lib/tinyasr/model';

import { audioContextCtor } from '@/platform/audio-context';

const WORKLET_FILE = 'live-transcribe-worklet.js';
const WASM_FILE = '/tinyasr/tinyasr.wasm';

export function createTinyasrEngine(): TinyasrEngine {
  const store = createIndexedDbTinyasrStore();
  return new TinyasrEngine({
    getModel: () => store.read(),
    workletUrl: WORKLET_FILE,
    createAudioContext: () => {
      const Ctor = audioContextCtor();
      if (Ctor === null) {
        throw new Error('no-audio-context');
      }
      return new Ctor({ sampleRate: 16_000 });
    },
    // iOS WKWebView ignores the requested 16 kHz rate; the mobile worklet
    // resamples the actual hardware rate to 16 kHz (same as Gemini Live).
    requireNativeSampleRate: false,
    wasmUrl: WASM_FILE,
  });
}

export type TinyasrLiveSessionStartOptions = {
  stream: MediaStream;
  /** Combined finals + interim text on every TinyASR event batch. */
  onInterim: (text: string) => void;
  /** Fired once capture and the worker session are ready. */
  onLive: () => void;
  onError: (message: string) => void;
};

export type TinyasrLiveSession = {
  start: (options: TinyasrLiveSessionStartOptions) => Promise<void>;
  stop: () => Promise<string>;
  cancel: () => Promise<void>;
};

export function createTinyasrLiveSession(
  engine: TinyasrEngine,
): TinyasrLiveSession {
  let take: TinyasrTake | null = null;
  let callbacks: TinyasrLiveSessionStartOptions | null = null;
  let lastText = '';
  let closed = false;

  return {
    start: async (options) => {
      callbacks = options;
      lastText = '';
      closed = false;
      const active = engine.startTake(options.stream, {
        onUpdate: (parts) => {
          lastText = parts.text;
          if (!closed) {
            callbacks?.onInterim(parts.text);
          }
        },
        onReady: () => {
          if (!closed) {
            callbacks?.onLive();
          }
        },
        onError: (message) => {
          if (!closed) {
            callbacks?.onError(message);
          }
        },
      });
      take = active;
      try {
        await active.ready;
      } catch (error) {
        throw new Error(tinyasrEngineErrorMessage(error));
      }
    },
    stop: async () => {
      if (take === null) {
        return lastText;
      }
      const active = take;
      const text = await active.stop();
      if (take === active) {
        take = null;
      }
      return text || lastText;
    },
    cancel: async () => {
      closed = true;
      const active = take;
      take = null;
      active?.cancel();
      callbacks = null;
    },
  };
}
