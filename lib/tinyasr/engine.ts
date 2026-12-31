/**
 * Shared browser runtime for TinyASR on-device recognition.
 *
 * One engine owns one worker + loaded model across takes (the model is
 * expensive to load). Each take starts the existing 16 kHz AudioWorklet (the
 * same PCM shape Gemini uses), queues early chunks while the worker/model
 * loads, then streams Int16 PCM to the worker. Stopping closes the mic graph
 * immediately, flushes the queued speech and resolves the settled transcript.
 *
 * No Chrome API, no network during recognition, no persistence of audio or
 * transcript: only the model bytes come from the caller's local store.
 */

import {
  TINYASR_BEAM,
  TINYASR_ERROR_FAILED,
  TINYASR_LANGUAGE,
  TINYASR_SAMPLE_RATE,
  applyTinyasrEvents,
  createTinyasrTranscriptState,
  parseTinyasrEvents,
  tinyasrTranscriptParts,
  tinyasrTranscriptText,
  type TinyasrModelBuffers,
  type TinyasrTranscriptParts,
  type TinyasrTranscriptState,
  type TinyasrWorkerRequest,
  type TinyasrWorkerResponse,
} from './core';
import { AUTO_STOP_MAX_MS } from '../recorder';
import {
  TINYASR_ERROR_CAPTURE,
  TINYASR_ERROR_MODEL_MISSING,
} from './core';

export const TINYASR_CAPTURE_WORKLET = 'live-transcribe-worklet.js';
export const TINYASR_CAPTURE_PROCESSOR = 'riff-live-transcribe';
export const TINYASR_PENDING_MAX_CHUNKS = AUTO_STOP_MAX_MS / 100;

export type TinyasrEngineErrorKind =
  | 'model-missing'
  | 'capture'
  | 'worker'
  | 'cancelled'
  | 'disposed';

export class TinyasrEngineError extends Error {
  readonly kind: TinyasrEngineErrorKind;

  constructor(kind: TinyasrEngineErrorKind, message: string = kind) {
    super(message);
    this.name = 'TinyasrEngineError';
    this.kind = kind;
  }
}

/** One learner-facing copy per TinyASR engine failure kind. */
export function tinyasrEngineErrorMessage(error: unknown): string {
  if (error instanceof TinyasrEngineError) {
    if (error.kind === 'model-missing') {
      return TINYASR_ERROR_MODEL_MISSING;
    }
    if (error.kind === 'capture') {
      return TINYASR_ERROR_CAPTURE;
    }
  }
  return TINYASR_ERROR_FAILED;
}

export type TinyasrCapture = {
  stop: () => void;
};

export type TinyasrTakeCallbacks = {
  onUpdate: (parts: TinyasrTranscriptParts) => void;
  onReady?: () => void;
  /** Post-ready failure while this take is active. */
  onError: (message: string) => void;
};

export type TinyasrTake = {
  /** Resolves once capture and worker session are ready; rejects on init failure. */
  ready: Promise<void>;
  /** Closes the mic, flushes cached speech and resolves the final transcript. */
  stop: () => Promise<string>;
  cancel: () => void;
};

export type TinyasrEngineDeps = {
  /** Read the cached compressed model; returns null when not downloaded. */
  getModel: () => Promise<TinyasrModelBuffers | null>;
  /** AudioWorklet module URL (extension chrome.runtime URL or mobile `/...`). */
  workletUrl: string;
  createAudioContext: () => AudioContext;
  /** Extension requires Chrome's requested 16 kHz; mobile resamples in its worklet. */
  requireNativeSampleRate?: boolean;
  createWorker?: () => Worker;
  /** Absolute URL or path of the bundled TinyASR WebAssembly. */
  wasmUrl: string;
  /** Test seam replacing the AudioWorklet mic graph. */
  startCapture?: (
    stream: MediaStream,
    onChunk: (pcm: ArrayBuffer) => void,
  ) => Promise<TinyasrCapture>;
};

type Waiter = {
  resolve: () => void;
  reject: (error: Error) => void;
};

type InternalTake = {
  callbacks: TinyasrTakeCallbacks;
  state: TinyasrTranscriptState;
  lastText: string;
  cancelled: boolean;
  stopRequested: boolean;
  failed: boolean;
  capture: TinyasrCapture | null;
  pending: ArrayBuffer[];
  workerStarted: boolean;
  readySettled: boolean;
  resolveReady: () => void;
  rejectReady: (error: Error) => void;
  ready: Promise<void>;
  startWaiter: Waiter | null;
  stopResolve: ((text: string) => void) | null;
  stopPromise: Promise<string> | null;
};

function parseWorkerRaw(raw: unknown): unknown {
  return raw;
}

export class TinyasrEngine {
  private worker: Worker | null = null;
  private wasmReady = false;
  private modelReady = false;
  private readyPromise: Promise<void> | null = null;
  private initWaiter: Waiter | null = null;
  private loadWaiter: Waiter | null = null;
  private take: InternalTake | null = null;
  private disposed = false;

  constructor(private readonly deps: TinyasrEngineDeps) {}

  private getWorker(): Worker {
    if (this.worker !== null) {
      return this.worker;
    }
    const worker =
      this.deps.createWorker?.() ??
      new Worker(new URL('./worker.ts', import.meta.url), {
        type: 'module',
      });
    worker.onmessage = (event: MessageEvent<TinyasrWorkerResponse>) => {
      this.handleWorkerMessage(event.data);
    };
    worker.onerror = (event) => {
      this.handleWorkerCrash(event.message || 'TinyASR worker error');
    };
    worker.onmessageerror = () => {
      this.handleWorkerCrash('TinyASR worker message error');
    };
    this.worker = worker;
    return worker;
  }

  private post(message: TinyasrWorkerRequest, transfer?: Transferable[]): void {
    const worker = this.getWorker();
    worker.postMessage(message, transfer ?? []);
  }

  private resetWorker(): void {
    const worker = this.worker;
    this.worker = null;
    this.wasmReady = false;
    this.modelReady = false;
    this.readyPromise = null;
    if (worker !== null) {
      worker.onmessage = null;
      worker.onerror = null;
      worker.onmessageerror = null;
      try {
        worker.terminate();
      } catch {
        // Already gone.
      }
    }
  }

  private rejectWaiters(error: Error): void {
    const init = this.initWaiter;
    this.initWaiter = null;
    init?.reject(error);
    const load = this.loadWaiter;
    this.loadWaiter = null;
    load?.reject(error);
    const take = this.take;
    if (take?.startWaiter !== null && take?.startWaiter !== undefined) {
      const waiter = take.startWaiter;
      take.startWaiter = null;
      waiter.reject(error);
    }
  }

  private handleWorkerCrash(message: string): void {
    const error = new TinyasrEngineError('worker', message);
    this.rejectWaiters(error);
    const take = this.take;
    this.resetWorker();
    if (take !== null) {
      if (!take.readySettled) {
        this.rejectReady(take, error);
      } else {
        this.failTake(take, TINYASR_ERROR_FAILED);
      }
    }
    this.readyPromise = null;
  }

  private handleWorkerMessage(message: TinyasrWorkerResponse): void {
    switch (message.type) {
      case 'ready': {
        const waiter = this.initWaiter;
        this.initWaiter = null;
        waiter?.resolve();
        return;
      }
      case 'loaded': {
        const waiter = this.loadWaiter;
        this.loadWaiter = null;
        waiter?.resolve();
        return;
      }
      case 'started': {
        const take = this.take;
        if (take !== null && take.startWaiter !== null) {
          const waiter = take.startWaiter;
          take.startWaiter = null;
          waiter.resolve();
        }
        return;
      }
      case 'events': {
        const take = this.take;
        if (take !== null && !take.cancelled) {
          this.applyEvents(take, parseWorkerRaw(message.raw));
        }
        return;
      }
      case 'stopped': {
        const take = this.take;
        if (take === null || take.cancelled) {
          return;
        }
        this.applyEvents(take, parseWorkerRaw(message.raw));
        const resolve = take.stopResolve;
        take.stopResolve = null;
        this.take = null;
        resolve?.(tinyasrTranscriptText(take.state));
        return;
      }
      case 'cancelled': {
        return;
      }
      case 'error': {
        const error = new TinyasrEngineError(
          'worker',
          message.message || TINYASR_ERROR_FAILED,
        );
        const startPending =
          this.take?.startWaiter !== null &&
          this.take?.startWaiter !== undefined;
        if (
          this.initWaiter !== null ||
          this.loadWaiter !== null ||
          startPending
        ) {
          this.rejectWaiters(error);
          return;
        }
        const take = this.take;
        if (take !== null) {
          this.failTake(take, TINYASR_ERROR_FAILED);
        }
        return;
      }
    }
  }

  private rejectReady(take: InternalTake, error: Error): void {
    if (take.readySettled) {
      return;
    }
    take.readySettled = true;
    take.rejectReady(error);
  }

  private resolveReady(take: InternalTake): void {
    if (take.readySettled) {
      return;
    }
    take.readySettled = true;
    take.resolveReady();
  }

  private failTake(take: InternalTake, message: string): void {
    if (take.failed || take.cancelled) {
      return;
    }
    take.failed = true;
    this.teardownCapture(take);
    take.pending = [];
    take.callbacks.onError(message);
    const resolve = take.stopResolve;
    take.stopResolve = null;
    if (this.take === take) {
      this.take = null;
    }
    resolve?.(tinyasrTranscriptText(take.state));
  }

  private applyEvents(take: InternalTake, raw: unknown): void {
    const events = parseTinyasrEvents(raw);
    if (events.length === 0) {
      return;
    }
    take.state = applyTinyasrEvents(take.state, events);
    const parts = tinyasrTranscriptParts(take.state);
    take.lastText = parts.text;
    take.callbacks.onUpdate(parts);
  }

  private ensureReady(): Promise<void> {
    if (this.disposed) {
      return Promise.reject(new TinyasrEngineError('disposed'));
    }
    if (this.worker !== null && this.modelReady) {
      return Promise.resolve();
    }
    if (this.readyPromise !== null) {
      return this.readyPromise;
    }
    const run = (async () => {
      if (this.worker === null) {
        this.getWorker();
      }
      if (!this.wasmReady) {
        const ready = new Promise<void>((resolve, reject) => {
          this.initWaiter = { resolve, reject };
        });
        // Worker may have failed synchronously only if literal construction
        // threw; guard with the try below.
        this.post({ type: 'init', wasmUrl: this.deps.wasmUrl });
        await ready;
        this.wasmReady = true;
      }
      if (!this.modelReady) {
        let model: TinyasrModelBuffers | null;
        try {
          model = await this.deps.getModel();
        } catch (error) {
          throw error instanceof TinyasrEngineError
            ? error
            : new TinyasrEngineError(
                'worker',
                error instanceof Error ? error.message : undefined,
              );
        }
        if (model === null) {
          throw new TinyasrEngineError('model-missing');
        }
        if (this.disposed) {
          throw new TinyasrEngineError('disposed');
        }
        const loaded = new Promise<void>((resolve, reject) => {
          this.loadWaiter = { resolve, reject };
        });
        this.post({ type: 'load', asr: model.asr, vad: model.vad }, [
          model.asr,
          model.vad,
        ]);
        await loaded;
        this.modelReady = true;
      }
    })();
    this.readyPromise = run;
    void run.then(
      () => {
        if (this.readyPromise === run) {
          this.readyPromise = null;
        }
      },
      () => {
        if (this.readyPromise === run) {
          this.readyPromise = null;
        }
      },
    );
    return run;
  }

  private defaultCapture(
    stream: MediaStream,
    onChunk: (pcm: ArrayBuffer) => void,
  ): Promise<TinyasrCapture> {
    const context = this.deps.createAudioContext();
    let active = true;
    let source: MediaStreamAudioSourceNode | null = null;
    let node: AudioWorkletNode | null = null;
    let gain: GainNode | null = null;

    const teardown = () => {
      if (!active) {
        return;
      }
      active = false;
      if (node !== null) {
        node.port.onmessage = null;
      }
      try {
        source?.disconnect();
        node?.disconnect();
        gain?.disconnect();
      } catch {
        // Already disconnected by a failed graph setup.
      }
      if (context.state !== 'closed') {
        void context.close().catch(() => undefined);
      }
    };

    return (async () => {
      try {
        if (Math.round(context.sampleRate) !== TINYASR_SAMPLE_RATE) {
          if (this.deps.requireNativeSampleRate === true) {
            throw new Error('unexpected-sample-rate');
          }
        }
        await context.audioWorklet.addModule(this.deps.workletUrl);
        if (!active) {
          throw new Error('cancelled');
        }
        source = context.createMediaStreamSource(stream);
        node = new AudioWorkletNode(context, TINYASR_CAPTURE_PROCESSOR, {
          processorOptions: { inputSampleRate: context.sampleRate },
        });
        gain = context.createGain();
        gain.gain.value = 0;
        node.port.onmessage = (event: MessageEvent) => {
          if (!active) {
            return;
          }
          const data: unknown = event.data;
          if (data instanceof ArrayBuffer && data.byteLength > 0) {
            onChunk(data);
          }
        };
        source.connect(node);
        node.connect(gain);
        gain.connect(context.destination);
        await context.resume();
        if (!active) {
          throw new Error('cancelled');
        }
        return { stop: teardown };
      } catch (error) {
        teardown();
        throw error;
      }
    })();
  }

  private openCapture(
    stream: MediaStream,
    onChunk: (pcm: ArrayBuffer) => void,
  ): Promise<TinyasrCapture> {
    if (this.deps.startCapture !== undefined) {
      return this.deps.startCapture(stream, onChunk);
    }
    return this.defaultCapture(stream, onChunk);
  }

  private teardownCapture(take: InternalTake): void {
    const capture = take.capture;
    take.capture = null;
    try {
      capture?.stop();
    } catch {
      // Graph may already be closed.
    }
  }

  private handleChunk(take: InternalTake, pcm: ArrayBuffer): void {
    if (
      take.cancelled ||
      take.stopRequested ||
      take.failed ||
      this.take !== take
    ) {
      return;
    }
    if (!take.workerStarted) {
      take.pending.push(pcm);
      if (take.pending.length > TINYASR_PENDING_MAX_CHUNKS) {
        take.pending.shift();
      }
      return;
    }
    this.post({ type: 'audio', pcm }, [pcm]);
  }

  private async beginTake(take: InternalTake, stream: MediaStream): Promise<void> {
    try {
      if (this.disposed) {
        throw new TinyasrEngineError('disposed');
      }
      let capture: TinyasrCapture;
      try {
        capture = await this.openCapture(stream, (pcm) => {
          this.handleChunk(take, pcm);
        });
      } catch (error) {
        if (error instanceof TinyasrEngineError) {
          throw error;
        }
        throw new TinyasrEngineError(
          'capture',
          error instanceof Error ? error.message : undefined,
        );
      }
      if (take.cancelled) {
        capture.stop();
        this.resolveReady(take);
        return;
      }
      if (take.stopRequested) {
        capture.stop();
      } else {
        take.capture = capture;
      }

      await this.ensureReady();
      if (take.cancelled) {
        this.resolveReady(take);
        return;
      }
      if (this.take !== take) {
        throw new TinyasrEngineError('cancelled');
      }

      const started = new Promise<void>((resolve, reject) => {
        take.startWaiter = { resolve, reject };
      });
      this.post({
        type: 'start',
        lang: TINYASR_LANGUAGE,
        beam: TINYASR_BEAM,
      });
      await started;
      if (take.cancelled) {
        // The worker created a session; free it without surfacing events.
        this.post({ type: 'cancel' });
        this.resolveReady(take);
        return;
      }
      take.workerStarted = true;
      const pending = take.pending;
      take.pending = [];
      for (const chunk of pending) {
        if (take.cancelled) {
          break;
        }
        this.post({ type: 'audio', pcm: chunk }, [chunk]);
      }
      this.resolveReady(take);
      take.callbacks.onReady?.();
    } catch (error) {
      if (!take.readySettled) {
        this.rejectReady(
          take,
          error instanceof Error
            ? error
            : new TinyasrEngineError('worker'),
        );
      }
      this.teardownCapture(take);
      if (this.take === take && !take.workerStarted) {
        this.take = null;
      }
    }
  }

  startTake(stream: MediaStream, callbacks: TinyasrTakeCallbacks): TinyasrTake {
    if (this.disposed) {
      return {
        ready: Promise.reject(new TinyasrEngineError('disposed')),
        stop: () => Promise.resolve(''),
        cancel: () => undefined,
      };
    }
    const previous = this.take;
    if (previous !== null) {
      this.cancelTake(previous);
    }

    let resolveReady!: () => void;
    let rejectReady!: (error: Error) => void;
    const ready = new Promise<void>((resolve, reject) => {
      resolveReady = resolve;
      rejectReady = reject;
    });
    const take: InternalTake = {
      callbacks,
      state: createTinyasrTranscriptState(),
      lastText: '',
      cancelled: false,
      stopRequested: false,
      failed: false,
      capture: null,
      pending: [],
      workerStarted: false,
      readySettled: false,
      resolveReady,
      rejectReady,
      ready,
      startWaiter: null,
      stopResolve: null,
      stopPromise: null,
    };
    this.take = take;
    void this.beginTake(take, stream);

    return {
      ready,
      stop: () => {
        take.stopRequested = true;
        this.teardownCapture(take);
        if (take.stopPromise !== null) {
          return take.stopPromise;
        }
        take.stopPromise = (async () => {
          try {
            await ready;
          } catch {
            return take.lastText;
          }
          if (take.cancelled || take.failed) {
            return take.lastText;
          }
          return await new Promise<string>((resolve) => {
            take.stopResolve = resolve;
            this.post({ type: 'stop' });
          });
        })();
        return take.stopPromise;
      },
      cancel: () => {
        this.cancelTake(take);
      },
    };
  }

  private cancelTake(take: InternalTake): void {
    if (take.cancelled) {
      return;
    }
    take.cancelled = true;
    this.teardownCapture(take);
    take.pending = [];
    if (this.take === take) {
      this.take = null;
    }
    if (take.workerStarted && this.worker !== null) {
      this.post({ type: 'cancel' });
    }
    if (!take.readySettled) {
      this.resolveReady(take);
    }
    const resolve = take.stopResolve;
    take.stopResolve = null;
    resolve?.(tinyasrTranscriptText(take.state));
    if (take.startWaiter !== null) {
      const waiter = take.startWaiter;
      take.startWaiter = null;
      waiter.resolve();
    }
  }

  dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    const take = this.take;
    if (take !== null) {
      this.cancelTake(take);
    }
    this.rejectWaiters(new TinyasrEngineError('disposed'));
    this.resetWorker();
  }
}
