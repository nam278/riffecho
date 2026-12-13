import { describe, expect, it } from 'vitest';

import type { Segment } from '@riff/lib/messages';

import {
  activeSegmentIndexAt,
  isAdJump,
  seekTargetMs,
  shouldAutoScroll,
} from '@/state/watch';

const SEGMENTS: Segment[] = [
  { id: 'seg_0', startMs: 0, endMs: 4_000, text: 'One' },
  { id: 'seg_4000', startMs: 4_000, endMs: 9_000, text: 'Two' },
  { id: 'seg_12000', startMs: 12_000, endMs: 15_000, text: 'Three' },
];

describe('activeSegmentIndexAt', () => {
  it('returns -1 before the first segment', () => {
    expect(activeSegmentIndexAt(SEGMENTS, -1)).toBe(-1);
  });

  it('returns the containing segment', () => {
    expect(activeSegmentIndexAt(SEGMENTS, 0)).toBe(0);
    expect(activeSegmentIndexAt(SEGMENTS, 3_999)).toBe(0);
    expect(activeSegmentIndexAt(SEGMENTS, 4_000)).toBe(1);
    expect(activeSegmentIndexAt(SEGMENTS, 14_000)).toBe(2);
  });

  it('keeps the previous segment across a gap', () => {
    expect(activeSegmentIndexAt(SEGMENTS, 10_000)).toBe(1);
  });

  it('keeps the last segment after the end', () => {
    expect(activeSegmentIndexAt(SEGMENTS, 99_000)).toBe(2);
  });

  it('returns -1 for an empty transcript', () => {
    expect(activeSegmentIndexAt([], 1_000)).toBe(-1);
  });
});

describe('seekTargetMs', () => {
  it('seeks 50ms past the segment start', () => {
    expect(seekTargetMs(SEGMENTS[1])).toBe(4_050);
  });
});

describe('shouldAutoScroll', () => {
  const base = { enabled: true, playing: true, nowMs: 10_000, pausedUntilMs: 0 };

  it('scrolls when enabled, playing and not paused', () => {
    expect(shouldAutoScroll(base)).toBe(true);
  });

  it('stays off when the setting is disabled', () => {
    expect(shouldAutoScroll({ ...base, enabled: false })).toBe(false);
  });

  it('stays off while paused by a transcript touch', () => {
    expect(shouldAutoScroll({ ...base, pausedUntilMs: 11_000 })).toBe(false);
    expect(shouldAutoScroll({ ...base, pausedUntilMs: 10_000 })).toBe(true);
  });

  it('stays off while paused', () => {
    expect(shouldAutoScroll({ ...base, playing: false })).toBe(false);
  });
});

describe('isAdJump', () => {
  it('flags a duration change', () => {
    expect(
      isAdJump({ timeMs: 5_000, durationMs: 60_000 }, { timeMs: 5_100, durationMs: 30_000 }),
    ).toBe(true);
  });

  it('flags a forward jump over 1.5s', () => {
    expect(
      isAdJump({ timeMs: 5_000, durationMs: 60_000 }, { timeMs: 8_000, durationMs: 60_000 }),
    ).toBe(true);
  });

  it('flags a backward jump over 1.5s', () => {
    expect(
      isAdJump({ timeMs: 20_000, durationMs: 60_000 }, { timeMs: 12_000, durationMs: 60_000 }),
    ).toBe(true);
  });

  it('accepts normal playback drift', () => {
    expect(
      isAdJump({ timeMs: 5_000, durationMs: 60_000 }, { timeMs: 5_120, durationMs: 60_000 }),
    ).toBe(false);
  });

  it('ignores the first sample', () => {
    expect(isAdJump(null, { timeMs: 5_000, durationMs: 60_000 })).toBe(false);
  });
});
