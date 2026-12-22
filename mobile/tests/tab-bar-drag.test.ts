import { describe, expect, it } from 'vitest';

import {
  dragOffset,
  isOutsideBar,
  tabIndexAt,
  tabStripBounds,
} from '@/app/tab-bar-drag';

// Four tabs of 84px between x=12 and x=348.
const strip = { left: 16, width: 328, count: 4 };

describe('tab bar drag', () => {
  it('centres the pill on the finger and keeps it inside the row', () => {
    expect(dragOffset(16 + 41, strip)).toBe(0);
    expect(dragOffset(16 + 164, strip)).toBe(123);
    expect(dragOffset(-50, strip)).toBe(0);
    expect(dragOffset(900, strip)).toBe(246);
  });

  it('picks the tab under the finger, clamped to the ends', () => {
    expect(tabIndexAt(17, strip)).toBe(0);
    expect(tabIndexAt(97, strip)).toBe(0);
    expect(tabIndexAt(98, strip)).toBe(1);
    expect(tabIndexAt(343, strip)).toBe(3);
    expect(tabIndexAt(-10, strip)).toBe(0);
    expect(tabIndexAt(900, strip)).toBe(3);
  });

  it('works with two or three tabs', () => {
    expect(tabIndexAt(200, { left: 20, width: 350, count: 2 })).toBe(1);
    expect(dragOffset(900, { left: 0, width: 300, count: 3 })).toBe(200);
  });

  it('takes the padding off the row box', () => {
    expect(tabStripBounds({ left: 12, width: 362 }, 4, 4)).toEqual({
      left: 16,
      width: 354,
      count: 4,
    });
  });

  it('cancels a drag released about 40px above or below the row', () => {
    const bar = { top: 800, bottom: 860 };
    expect(isOutsideBar(830, bar)).toBe(false);
    expect(isOutsideBar(761, bar)).toBe(false);
    expect(isOutsideBar(759, bar)).toBe(true);
    expect(isOutsideBar(901, bar)).toBe(true);
  });
});
