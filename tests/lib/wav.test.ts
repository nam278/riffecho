import { describe, expect, it } from 'vitest';

import {
  encodePcm16MonoWav,
  encodeWavPcm16Mono,
  mixChannelsToMono,
} from '@/lib/wav';

function ascii(view: DataView, offset: number, length: number): string {
  let text = '';
  for (let index = 0; index < length; index += 1) {
    text += String.fromCharCode(view.getUint8(offset + index));
  }
  return text;
}

describe('encodeWavPcm16Mono', () => {
  it('writes a mono 16-bit PCM WAV header', () => {
    const wav = encodeWavPcm16Mono(new Float32Array([0, 0.5]), 48_000);
    const view = new DataView(wav);

    expect(wav.byteLength).toBe(44 + 2 * 2);
    expect(ascii(view, 0, 4)).toBe('RIFF');
    expect(view.getUint32(4, true)).toBe(36 + 2 * 2);
    expect(ascii(view, 8, 4)).toBe('WAVE');
    expect(ascii(view, 12, 4)).toBe('fmt ');
    expect(view.getUint32(16, true)).toBe(16);
    expect(view.getUint16(20, true)).toBe(1); // PCM
    expect(view.getUint16(22, true)).toBe(1); // mono
    expect(view.getUint32(24, true)).toBe(48_000);
    expect(view.getUint32(28, true)).toBe(96_000); // 48k * 2 bytes
    expect(view.getUint16(32, true)).toBe(2); // block align
    expect(view.getUint16(34, true)).toBe(16); // bits per sample
    expect(ascii(view, 36, 4)).toBe('data');
    expect(view.getUint32(40, true)).toBe(2 * 2);
  });

  it('converts float samples into clamped little-endian int16', () => {
    const wav = encodeWavPcm16Mono(
      new Float32Array([0, 0.5, -0.5, 1, -1, Number.NaN, 2, -2]),
      44_100,
    );
    const view = new DataView(wav);

    expect(view.getInt16(44, true)).toBe(0);
    expect(view.getInt16(46, true)).toBe(16_384);
    expect(view.getInt16(48, true)).toBe(-16_384);
    expect(view.getInt16(50, true)).toBe(32_767);
    expect(view.getInt16(52, true)).toBe(-32_768);
    expect(view.getInt16(54, true)).toBe(0);
    expect(view.getInt16(56, true)).toBe(32_767);
    expect(view.getInt16(58, true)).toBe(-32_768);
  });

  it('keeps an empty take a valid empty WAV', () => {
    const wav = encodeWavPcm16Mono(new Float32Array(0), 48_000);
    const view = new DataView(wav);

    expect(wav.byteLength).toBe(44);
    expect(view.getUint32(40, true)).toBe(0);
  });

  it('falls back to 48 kHz for a malformed sample rate', () => {
    const wav = encodeWavPcm16Mono(new Float32Array([0]), 0);
    expect(new DataView(wav).getUint32(24, true)).toBe(48_000);
  });
});

describe('encodePcm16MonoWav', () => {
  it('wraps PCM16 bytes without changing their values', () => {
    const wav = encodePcm16MonoWav(
      new Uint8Array([0x34, 0x12, 0x78, 0x56]),
      16_000,
    );
    const view = new DataView(wav);

    expect(wav.byteLength).toBe(44 + 4);
    expect(ascii(view, 0, 4)).toBe('RIFF');
    expect(view.getUint32(4, true)).toBe(36 + 4);
    expect(ascii(view, 8, 4)).toBe('WAVE');
    expect(view.getUint16(20, true)).toBe(1); // PCM
    expect(view.getUint16(22, true)).toBe(1); // mono
    expect(view.getUint32(24, true)).toBe(16_000);
    expect(view.getUint32(28, true)).toBe(32_000);
    expect(view.getUint16(34, true)).toBe(16); // bits per sample
    expect(view.getUint32(40, true)).toBe(4);
    expect(view.getInt16(44, true)).toBe(0x1234);
    expect(view.getInt16(46, true)).toBe(0x5678);
  });

  it('drops an odd trailing byte that cannot form a sample', () => {
    const wav = encodePcm16MonoWav(new Uint8Array([1, 0, 2]), 24_000);
    const view = new DataView(wav);

    expect(wav.byteLength).toBe(46);
    expect(view.getUint32(40, true)).toBe(2);
  });

  it('falls back to 48 kHz for a malformed sample rate', () => {
    const wav = encodePcm16MonoWav(new Uint8Array([0, 0]), 0);
    expect(new DataView(wav).getUint32(24, true)).toBe(48_000);
  });
});

describe('mixChannelsToMono', () => {
  it('averages every channel sample by sample', () => {
    const mono = mixChannelsToMono([
      new Float32Array([1, 0, -1]),
      new Float32Array([0, 1, -1]),
    ]);

    expect(Array.from(mono)).toEqual([0.5, 0.5, -1]);
  });

  it('passes mono audio through and handles no channels', () => {
    const samples = new Float32Array([0.25, -0.25]);
    expect(mixChannelsToMono([samples])).toBe(samples);
    expect(mixChannelsToMono([]).length).toBe(0);
  });
});
