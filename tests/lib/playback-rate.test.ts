import { describe, expect, it } from 'vitest';

import {
  isPlaybackRate,
  nearestPlaybackRate,
  PLAYBACK_RATES,
} from '@/lib/playback-rate';

describe('the listening speeds', () => {
  it('are the same six steps everywhere', () => {
    expect(PLAYBACK_RATES).toEqual([0.5, 0.75, 1, 1.25, 1.5, 2]);
    expect(PLAYBACK_RATES.every(isPlaybackRate)).toBe(true);
    expect(isPlaybackRate(0.9)).toBe(false);
    expect(isPlaybackRate('1')).toBe(false);
  });

  it.each([
    [0.2, 0.5],
    [0.9, 1],
    [1.05, 1],
    [1.2, 1.25],
    [1.7, 1.5],
    [1.8, 2],
    [3, 2],
  ])('takes %s to the nearest step, %s', (rate, step) => {
    expect(nearestPlaybackRate(rate)).toBe(step);
  });
});
