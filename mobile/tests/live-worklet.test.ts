/**
 * Pins the mobile worklet's resampling (the one deliberate delta from the
 * extension copy): iOS WKWebView runs the AudioContext at the hardware
 * rate, so 44.1/48 kHz input must become 16 kHz PCM16, and 16 kHz input
 * must pass through unchanged. The worklet source is evaluated with
 * stubbed AudioWorklet globals; no audio device is involved.
 */
import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

const SOURCE = readFileSync(
  new URL('../public/live-transcribe-worklet.js', import.meta.url),
  'utf8',
);

type ProcessorInstance = {
  port: { messages: Int16Array[] };
  process: (inputs: Float32Array[][]) => boolean;
};

function loadProcessor(options: {
  inputSampleRate?: number;
  scopeRate?: number;
}): ProcessorInstance {
  const registered = new Map<string, new (options?: unknown) => ProcessorInstance>();

  class AudioWorkletProcessor {
    port = {
      messages: [] as Int16Array[],
      postMessage: (buffer: ArrayBuffer) => {
        this.port.messages.push(new Int16Array(buffer.slice(0)));
      },
    };
  }

  const run = new Function(
    'AudioWorkletProcessor',
    'registerProcessor',
    'sampleRate',
    SOURCE,
  ) as (
    base: typeof AudioWorkletProcessor,
    register: (name: string, cls: unknown) => void,
    scopeRate: number,
  ) => void;
  run(
    AudioWorkletProcessor,
    (name, cls) => {
      registered.set(name, cls as never);
    },
    options.scopeRate ?? 48000,
  );

  const Ctor = registered.get('riff-live-transcribe');
  if (!Ctor) throw new Error('worklet did not register its processor');
  return new Ctor({
    processorOptions:
      options.inputSampleRate === undefined
        ? undefined
        : { inputSampleRate: options.inputSampleRate },
  });
}

function feed(
  processor: ProcessorInstance,
  samples: Float32Array,
  blockSize = 128,
): void {
  for (let offset = 0; offset < samples.length; offset += blockSize) {
    const block = samples.subarray(offset, offset + blockSize);
    expect(
      processor.process([[new Float32Array(block)]]),
    ).toBe(true);
  }
}

function collect(processor: ProcessorInstance): number[] {
  return processor.port.messages.flatMap((chunk) => Array.from(chunk));
}

function toPcm(value: number): number {
  const clamped = Math.max(-1, Math.min(1, value));
  return Math.trunc(clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff);
}

describe('live-transcribe worklet resampling', () => {
  it('downsamples 48 kHz input to 16 kHz PCM (3:1)', () => {
    const processor = loadProcessor({ inputSampleRate: 48000 });
    const input = new Float32Array(48000);
    for (let i = 0; i < input.length; i += 1) {
      input[i] = i / 48000; // 0 → ~1 linear ramp
    }
    feed(processor, input);
    const out = collect(processor);
    expect(out.length).toBe(16000);
    expect(processor.port.messages.length).toBe(10); // 1600-sample chunks
    // Output k ≈ input[3k] under linear interpolation of a ramp.
    expect(out[0]).toBe(0);
    expect(out[100]).toBeCloseTo(toPcm(300 / 48000), 0);
    expect(out[8000]).toBeCloseTo(toPcm(24000 / 48000), 0);
    expect(out[15999]).toBeCloseTo(toPcm(47997 / 48000), 0);
  });

  it('downsamples 44.1 kHz input to 16 kHz PCM', () => {
    const processor = loadProcessor({ inputSampleRate: 44100 });
    const input = new Float32Array(44100).fill(0.25);
    feed(processor, input);
    const out = collect(processor);
    expect(out.length).toBe(16000);
    expect(out[0]).toBe(toPcm(0.25));
    expect(out[15999]).toBe(toPcm(0.25));
  });

  it('passes 16 kHz input through unchanged', () => {
    const processor = loadProcessor({ inputSampleRate: 16000 });
    // One extra sample: interpolation inherently lags one input sample
    // (an output needs the NEXT sample to interpolate against).
    const input = new Float32Array(1601);
    for (let i = 0; i < input.length; i += 1) {
      input[i] = i % 2 === 0 ? 0.5 : -0.5;
    }
    feed(processor, input);
    const out = collect(processor);
    expect(out.length).toBe(1600);
    expect(out[0]).toBe(toPcm(0.5));
    expect(out[1]).toBe(toPcm(-0.5));
    expect(out[1599]).toBe(toPcm(-0.5));
  });

  it('falls back to the worklet-scope sampleRate without processorOptions', () => {
    const processor = loadProcessor({ scopeRate: 48000 });
    feed(processor, new Float32Array(4800).fill(-0.25));
    const out = collect(processor);
    expect(out.length).toBe(1600);
    expect(out[0]).toBe(toPcm(-0.25));
  });

  it('tolerates empty blocks and stays silent until a chunk fills', () => {
    const processor = loadProcessor({ inputSampleRate: 48000 });
    expect(processor.process([[]])).toBe(true);
    expect(processor.process([])).toBe(true);
    feed(processor, new Float32Array(128));
    expect(collect(processor).length).toBe(0);
  });
});
