import { describe, expect, it } from 'vitest';

import { base64ToBytes, bytesToBase64 } from '@/lib/base64';

describe('base64ToBytes', () => {
  it('decodes padded, unpadded and whitespace-containing input', () => {
    expect(Array.from(base64ToBytes('SGk='))).toEqual([72, 105]);
    expect(Array.from(base64ToBytes('SGk'))).toEqual([72, 105]);
    expect(Array.from(base64ToBytes('SG\nk='))).toEqual([72, 105]);
    expect(Array.from(base64ToBytes(''))).toEqual([]);
  });

  it('round-trips every byte value', () => {
    const bytes = Uint8Array.from({ length: 256 }, (_, index) => index);
    expect(Array.from(base64ToBytes(bytesToBase64(bytes)))).toEqual(
      Array.from(bytes),
    );
  });

  it('ignores unknown characters and an impossible lone tail', () => {
    expect(Array.from(base64ToBytes('!!!!'))).toEqual([]);
    expect(Array.from(base64ToBytes('SGk!'))).toEqual([72, 105]);
    expect(Array.from(base64ToBytes('A'))).toEqual([]);
  });
});
