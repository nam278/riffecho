/**
 * Minimal WAV wrapping for native TTS audio (v1.30, ticket #109).
 *
 * Gemini's `audio/L16` response is headerless 16-bit mono PCM; lookup playback
 * needs a WAV container for `decodeAudioData`. This pure encoder keeps the PCM
 * bytes untouched so Vitest can pin the header without audio hardware.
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
