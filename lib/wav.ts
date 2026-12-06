/**
 * Minimal WAV encoding for take scoring (v1.30, ticket #108).
 *
 * Gemini's OpenAI-compatible audio part accepts WAV, while the recorder stores
 * WebM/Opus. The browser adapter decodes the take with `AudioContext` and calls
 * this pure 16-bit mono PCM encoder; Vitest can then pin the header and sample
 * bytes without a DOM or audio hardware.
 */

const HEADER_BYTES = 44;
const BITS_PER_SAMPLE = 16;
const BYTES_PER_SAMPLE = BITS_PER_SAMPLE / 8;
const CHANNELS = 1;
const FALLBACK_SAMPLE_RATE = 48_000;

function writeAscii(view: DataView, offset: number, text: string): void {
  for (let index = 0; index < text.length; index += 1) {
    view.setUint8(offset + index, text.charCodeAt(index));
  }
}

function floatToPcm16(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }
  const clamped = Math.max(-1, Math.min(1, value));
  return clamped < 0
    ? Math.round(clamped * 0x8000)
    : Math.round(clamped * 0x7fff);
}

/**
 * Average all decoded channels into one track. A take is recorded mono, but
 * `decodeAudioData` can still hand back more than one channel.
 */
export function mixChannelsToMono(
  channels: readonly Float32Array[],
): Float32Array {
  if (channels.length === 0) {
    return new Float32Array(0);
  }
  if (channels.length === 1) {
    return channels[0]!;
  }

  const length = Math.min(...channels.map((channel) => channel.length));
  const mono = new Float32Array(length);
  for (let index = 0; index < length; index += 1) {
    let sum = 0;
    for (const channel of channels) {
      sum += channel[index] ?? 0;
    }
    mono[index] = sum / channels.length;
  }
  return mono;
}

function writeWavHeader(
  view: DataView,
  dataSize: number,
  sampleRate: number,
): void {
  writeAscii(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeAscii(view, 8, 'WAVE');

  writeAscii(view, 12, 'fmt ');
  view.setUint32(16, 16, true); // PCM fmt chunk size
  view.setUint16(20, 1, true); // format: PCM
  view.setUint16(22, CHANNELS, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * CHANNELS * BYTES_PER_SAMPLE, true);
  view.setUint16(32, CHANNELS * BYTES_PER_SAMPLE, true);
  view.setUint16(34, BITS_PER_SAMPLE, true);

  writeAscii(view, 36, 'data');
  view.setUint32(40, dataSize, true);
}

function normalizeSampleRate(sampleRate: number): number {
  return Number.isFinite(sampleRate) && sampleRate > 0
    ? Math.round(sampleRate)
    : FALLBACK_SAMPLE_RATE;
}

/**
 * RIFF/WAVE, one `fmt ` chunk (PCM 16-bit mono) and one `data` chunk. The
 * result is the exact byte shape Gemini's `input_audio` part expects.
 */
export function encodeWavPcm16Mono(
  samples: Float32Array,
  sampleRate: number,
): ArrayBuffer {
  const rate = normalizeSampleRate(sampleRate);
  const dataSize = samples.length * BYTES_PER_SAMPLE;
  const buffer = new ArrayBuffer(HEADER_BYTES + dataSize);
  const view = new DataView(buffer);

  writeWavHeader(view, dataSize, rate);

  let offset = HEADER_BYTES;
  for (const sample of samples) {
    view.setInt16(offset, floatToPcm16(sample), true);
    offset += BYTES_PER_SAMPLE;
  }

  return buffer;
}

/**
 * Wrap already-encoded little-endian PCM16 mono bytes in a WAV header (v1.30
 * TTS). Gemini's `audio/L16` response is headerless, so this keeps the byte
 * data untouched instead of round-tripping through Float32 samples. An odd
 * trailing byte cannot form a sample and is dropped.
 */
export function encodePcm16MonoWav(
  pcm: Uint8Array,
  sampleRate: number,
): ArrayBuffer {
  const rate = normalizeSampleRate(sampleRate);
  const dataSize = pcm.length - (pcm.length % BYTES_PER_SAMPLE);
  const buffer = new ArrayBuffer(HEADER_BYTES + dataSize);
  const view = new DataView(buffer);

  writeWavHeader(view, dataSize, rate);
  new Uint8Array(buffer, HEADER_BYTES, dataSize).set(pcm.subarray(0, dataSize));

  return buffer;
}
