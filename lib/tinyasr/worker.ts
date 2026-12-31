/**
 * TinyASR WebAssembly worker (adapted from the upstream web demo,
 * Apache-2.0, pinned commit in `core.ts`).
 *
 * All heavy work stays off the UI thread: WASM instantiation, gzip
 * decompression, model load and each recognition session. The main thread
 * only sends compressed model bytes once, then 16 kHz Int16 PCM chunks and
 * stop/cancel commands.
 */

import { gunzipSync } from 'fflate';

import type {
  TinyasrWorkerRequest,
  TinyasrWorkerResponse,
} from './core';

type WasmExports = {
  memory: WebAssembly.Memory;
  tinyasr_alloc: (bytes: number) => number;
  tinyasr_dealloc: (pointer: number, bytes: number) => void;
  tinyasr_load: (
    asr: number,
    asrLen: number,
    vad: number,
    vadLen: number,
    err: number,
    errLen: number,
  ) => number;
  tinyasr_free: (models: number) => void;
  tinyasr_session_new: (
    models: number,
    lang: number,
    clock: number,
    beam: number,
    lowCpu: number,
    err: number,
    errLen: number,
  ) => number;
  tinyasr_session_push: (
    session: number,
    pcm: number,
    count: number,
  ) => number;
  tinyasr_session_finish: (session: number) => number;
  tinyasr_session_free: (session: number) => void;
  tinyasr_clock: () => number;
};

type WorkerScope = {
  onmessage: ((event: MessageEvent<TinyasrWorkerRequest>) => void) | null;
  postMessage: (message: TinyasrWorkerResponse) => void;
};

const scope = self as unknown as WorkerScope;

let wasm: WasmExports | null = null;
let model = 0;
let session = 0;

function bytes(): Uint8Array {
  if (wasm === null) {
    throw new Error('TinyASR wasm is not ready');
  }
  return new Uint8Array(wasm.memory.buffer);
}

function str(pointer: number): string | null {
  if (pointer === 0) {
    return null;
  }
  const memory = bytes();
  let end = pointer;
  while (end < memory.length && memory[end] !== 0) {
    end += 1;
  }
  return new TextDecoder().decode(memory.slice(pointer, end));
}

function put(data: Uint8Array): [pointer: number, length: number] {
  if (wasm === null) {
    throw new Error('TinyASR wasm is not ready');
  }
  const pointer = wasm.tinyasr_alloc(Math.max(1, data.byteLength));
  bytes().set(data, pointer);
  return [pointer, data.byteLength];
}

function free(pointer: number, length: number): void {
  wasm?.tinyasr_dealloc(pointer, Math.max(1, length));
}

function readError(pointer: number, length: number): string {
  const message = str(pointer);
  free(pointer, length);
  return message ?? '';
}

async function ensureWasm(wasmUrl: string): Promise<void> {
  if (wasm !== null) {
    return;
  }
  const response = await fetch(wasmUrl);
  if (!response.ok) {
    throw new Error(`could not load TinyASR wasm (${response.status})`);
  }
  const moduleBytes = await response.arrayBuffer();
  const { instance } = await WebAssembly.instantiate(moduleBytes, {
    env: {
      now: () => performance.now() / 1000,
    },
  });
  wasm = instance.exports as unknown as WasmExports;
}

function stopInternal(): void {
  if (session !== 0 && wasm !== null) {
    wasm.tinyasr_session_free(session);
    session = 0;
  }
}

function loadModel(asrGz: ArrayBuffer, vadGz: ArrayBuffer): void {
  if (wasm === null) {
    throw new Error('TinyASR wasm is not ready');
  }
  const asr = gunzipSync(new Uint8Array(asrGz));
  const vad = gunzipSync(new Uint8Array(vadGz));
  stopInternal();
  if (model !== 0) {
    wasm.tinyasr_free(model);
    model = 0;
  }
  const asrCopy = put(asr);
  const vadCopy = put(vad);
  const err = wasm.tinyasr_alloc(256);
  bytes()[err] = 0;
  let loaded = 0;
  try {
    loaded = wasm.tinyasr_load(
      asrCopy[0],
      asrCopy[1],
      vadCopy[0],
      vadCopy[1],
      err,
      256,
    );
    const message = readError(err, 256);
    if (loaded === 0) {
      throw new Error(message || 'could not load TinyASR model');
    }
  } finally {
    free(asrCopy[0], asrCopy[1]);
    free(vadCopy[0], vadCopy[1]);
  }
  model = loaded;
}

function startSession(lang: string, beam: number): void {
  if (wasm === null || model === 0) {
    throw new Error('TinyASR model is not loaded');
  }
  stopInternal();
  const language = put(new TextEncoder().encode(`${lang}\0`));
  const err = wasm.tinyasr_alloc(512);
  bytes()[err] = 0;
  let started = 0;
  try {
    started = wasm.tinyasr_session_new(
      model,
      language[0],
      wasm.tinyasr_clock(),
      beam,
      0,
      err,
      512,
    );
    const message = readError(err, 512);
    if (started === 0) {
      throw new Error(message || 'could not start TinyASR');
    }
  } finally {
    free(language[0], language[1]);
  }
  session = started;
}

function pushPcm(pcmBuffer: ArrayBuffer): unknown {
  if (wasm === null || session === 0) {
    return [];
  }
  const input = new Int16Array(pcmBuffer);
  if (input.length === 0) {
    return [];
  }
  const sampleCount = input.length;
  const pointer = wasm.tinyasr_alloc(sampleCount * 4);
  try {
    const samples = new Float32Array(wasm.memory.buffer, pointer, sampleCount);
    for (let index = 0; index < sampleCount; index += 1) {
      const sample = input[index] ?? 0;
      samples[index] = sample < 0 ? sample / 0x8000 : sample / 0x7fff;
    }
    const raw = str(wasm.tinyasr_session_push(session, pointer, sampleCount));
    return raw === null ? [] : JSON.parse(raw);
  } finally {
    wasm.tinyasr_dealloc(pointer, sampleCount * 4);
  }
}

function finishSession(): unknown {
  if (wasm === null || session === 0) {
    return [];
  }
  const raw = str(wasm.tinyasr_session_finish(session));
  stopInternal();
  return raw === null ? [] : JSON.parse(raw);
}

function fail(error: unknown): void {
  try {
    stopInternal();
  } catch {
    session = 0;
  }
  scope.postMessage({
    type: 'error',
    message: error instanceof Error ? error.message : String(error),
  });
}

async function handle(message: TinyasrWorkerRequest): Promise<void> {
  switch (message.type) {
    case 'init':
      await ensureWasm(message.wasmUrl);
      scope.postMessage({ type: 'ready' });
      break;
    case 'load':
      loadModel(message.asr, message.vad);
      scope.postMessage({ type: 'loaded' });
      break;
    case 'start':
      startSession(message.lang, message.beam);
      scope.postMessage({ type: 'started' });
      break;
    case 'audio': {
      const raw = pushPcm(message.pcm);
      scope.postMessage({ type: 'events', raw });
      break;
    }
    case 'stop':
      scope.postMessage({ type: 'stopped', raw: finishSession() });
      break;
    case 'cancel':
      stopInternal();
      scope.postMessage({ type: 'cancelled' });
      break;
  }
}

scope.onmessage = (event) => {
  void handle(event.data).catch(fail);
};
