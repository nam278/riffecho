import { describe, expect, it } from 'vitest';

import { isCancelledTap } from '@/state/tap-gesture';

const tap = {
  word: 'economy',
  movePx: 4,
  elapsedMs: 180,
  scrollDeltaPx: 0,
};

describe('isCancelledTap', () => {
  it('keeps a slightly drifted tap the browser cancelled', () => {
    expect(isCancelledTap(tap)).toBe(true);
  });

  it('keeps a tap at the drift and time limits', () => {
    expect(isCancelledTap({ ...tap, movePx: 12, elapsedMs: 500 })).toBe(true);
  });

  it('rejects a pan that moved the list', () => {
    expect(isCancelledTap({ ...tap, scrollDeltaPx: -18 })).toBe(false);
    expect(isCancelledTap({ ...tap, scrollDeltaPx: 3 })).toBe(false);
  });

  it('rejects a scroll even when no move event reported the drift', () => {
    // A pan cancels the pointer as soon as it starts: the move distance
    // can still read 0, but the list has scrolled.
    expect(isCancelledTap({ ...tap, movePx: 0, scrollDeltaPx: 9 })).toBe(
      false,
    );
  });

  it('rejects a long press (selection, not a tap)', () => {
    expect(isCancelledTap({ ...tap, elapsedMs: 620 })).toBe(false);
  });

  it('rejects a touch that missed the text', () => {
    expect(isCancelledTap({ ...tap, word: '' })).toBe(false);
  });

  it('rejects a real drag', () => {
    expect(isCancelledTap({ ...tap, movePx: 60 })).toBe(false);
  });
});
