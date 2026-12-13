/**
 * Live Luyện transcription AudioWorklet — mobile copy of the extension's
 * `public/live-transcribe-worklet.js` (v1.30, ticket #112) with ONE
 * deliberate delta: resampling.
 *
 * The extension creates its AudioContext at 16 kHz and Chrome honors the
 * requested sampleRate, so its worklet can assume 16 kHz input. iOS
 * WKWebView ignores the sampleRate option and runs the context at the
 * hardware rate (44.1/48 kHz), so the mobile processor linearly
 * resamples from the actual input rate (passed via processorOptions,
 * falling back to the processor-scope `sampleRate`) down to 16 kHz
 * before the same Float32 → signed 16-bit LE PCM conversion. Output is
 * identical in shape: one ~100 ms chunk (1,600 samples at 16 kHz) per
 * message, buffer transferred.
 *
 * Dependency-free by design: AudioWorklet modules load outside the
 * page's normal module graph.
 */

const CHUNK_SAMPLES = 1600;
const TARGET_RATE = 16000;

class LiveTranscribeProcessor extends AudioWorkletProcessor {
  constructor(options) {
    super();
    const declared =
      options && options.processorOptions
        ? options.processorOptions.inputSampleRate
        : undefined;
    const inputRate =
      typeof declared === 'number' && declared > 0 ? declared : sampleRate;
    this.ratio =
      Number.isFinite(inputRate) && inputRate > 0
        ? inputRate / TARGET_RATE
        : 1;
    this.queue = [];
    this.pos = 0;
    this.chunk = new Int16Array(CHUNK_SAMPLES);
    this.offset = 0;
  }

  emit(sample) {
    const clamped = Math.max(-1, Math.min(1, sample));
    // Standard signed 16-bit conversion: negative full scale is -0x8000.
    this.chunk[this.offset] =
      clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
    this.offset += 1;
    if (this.offset === CHUNK_SAMPLES) {
      const ready = this.chunk;
      this.port.postMessage(ready.buffer, [ready.buffer]);
      this.chunk = new Int16Array(CHUNK_SAMPLES);
      this.offset = 0;
    }
  }

  process(inputs) {
    const input = inputs[0];
    const channel = input && input[0];
    if (!channel) {
      return true;
    }

    for (let index = 0; index < channel.length; index += 1) {
      this.queue.push(channel[index]);
    }

    while (this.pos + 1 < this.queue.length) {
      const base = Math.floor(this.pos);
      const frac = this.pos - base;
      const value =
        this.queue[base] * (1 - frac) + this.queue[base + 1] * frac;
      this.emit(value);
      this.pos += this.ratio;
    }

    // pos can overshoot the queue end by up to ratio-1 after the last
    // emit in a block; drop only samples that actually exist so pos
    // stays aligned with the next unseen sample when blocks append.
    const drop = Math.min(Math.floor(this.pos), this.queue.length);
    if (drop > 0) {
      this.queue.splice(0, drop);
      this.pos -= drop;
    }

    return true;
  }
}

registerProcessor('riff-live-transcribe', LiveTranscribeProcessor);
