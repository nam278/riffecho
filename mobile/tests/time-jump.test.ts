import { describe, expect, it } from 'vitest';
import { isTimeJump } from '@/spike/time-jump';

describe('isTimeJump', () => {
  it('flags a forward jump larger than the tolerance', () => {
    expect(isTimeJump(10_000, 14_000)).toBe(true);
  });

  it('ignores normal playback progress and small seeks', () => {
    expect(isTimeJump(10_000, 10_500)).toBe(false);
    expect(isTimeJump(10_000, 9_000)).toBe(false);
  });
});
