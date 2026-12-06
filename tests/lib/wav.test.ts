import { describe, expect, it } from 'vitest';

import { encodePcm16MonoWav } from '@/lib/wav';

function ascii(view: DataView, offset: number, length: number): string {
  let text = '';
  for (let index = 0; index < length; index += 1) {
    text += String.fromCharCode(view.getUint8(offset + index));
  }
  return text;
}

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
