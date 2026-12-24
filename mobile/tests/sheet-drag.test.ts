/** Decisions of dragging a bottom sheet down to close it (mobile spec §6.8). */
import { describe, expect, it } from 'vitest';

import {
  decideSheetDrag,
  shouldCloseSheet,
  stretchSheet,
} from '@/app/sheet-drag';

describe('start of a sheet drag', () => {
  const body = { fromHeader: false, atTop: true };

  it('waits until the finger has moved', () => {
    expect(decideSheetDrag({ dx: 3, dy: 4, ...body })).toBe('wait');
  });

  it('takes a downward pull from a body that is at its top', () => {
    expect(decideSheetDrag({ dx: 2, dy: 12, ...body })).toBe('drag');
  });

  it('leaves a scrolled body, upward and sideways moves alone', () => {
    expect(
      decideSheetDrag({ dx: 0, dy: 12, fromHeader: false, atTop: false }),
    ).toBe('ignore');
    expect(decideSheetDrag({ dx: 0, dy: -12, ...body })).toBe('ignore');
    expect(decideSheetDrag({ dx: 20, dy: 10, ...body })).toBe('ignore');
  });

  it('takes any vertical pull on the header, scrolled or not', () => {
    const header = { fromHeader: true, atTop: false };
    expect(decideSheetDrag({ dx: 0, dy: -12, ...header })).toBe('drag');
    expect(decideSheetDrag({ dx: 0, dy: 12, ...header })).toBe('drag');
    expect(decideSheetDrag({ dx: 20, dy: 10, ...header })).toBe('ignore');
  });
});

describe('release of a dragged sheet', () => {
  const sheet = { height: 400 };

  it('closes past a quarter of the height', () => {
    expect(shouldCloseSheet({ ...sheet, distance: 101, velocity: 0 })).toBe(true);
    expect(shouldCloseSheet({ ...sheet, distance: 99, velocity: 0 })).toBe(false);
  });

  it('closes on a quick flick down, not on a wobble', () => {
    expect(shouldCloseSheet({ ...sheet, distance: 40, velocity: 0.8 })).toBe(true);
    expect(shouldCloseSheet({ ...sheet, distance: 4, velocity: 0.8 })).toBe(false);
  });

  it('stays when the finger was on its way back up', () => {
    expect(shouldCloseSheet({ ...sheet, distance: 200, velocity: -0.5 })).toBe(
      false,
    );
  });

  it('gives less and less when pulled up, never more than a little', () => {
    expect(stretchSheet(0)).toBe(0);
    expect(stretchSheet(20)).toBeLessThan(10);
    expect(stretchSheet(2000)).toBeLessThanOrEqual(12);
    expect(stretchSheet(200)).toBeGreaterThan(stretchSheet(20));
  });
});
