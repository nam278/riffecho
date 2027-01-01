import { describe, expect, it } from 'vitest';

import type { Segment } from '@riff/lib/messages';

import {
  activeSegmentIndexAt,
  spokenSegmentIndexAt,
  dictationPreferredSegmentId,
  isAdJump,
  isForeignDuration,
  playerErrorNotice,
  nearEnd,
  seekTargetMs,
  shouldAutoScroll,
  startsOver,
  fullscreenVideoWidthCss,
  videoWidthCss,
  watchMainView,
} from '@/state/watch';

const SEGMENTS: Segment[] = [
  { id: 'seg_0', startMs: 0, endMs: 4_000, text: 'One' },
  { id: 'seg_4000', startMs: 4_000, endMs: 9_000, text: 'Two' },
  { id: 'seg_12000', startMs: 12_000, endMs: 15_000, text: 'Three' },
];

describe('a place at or near the end (§6.3)', () => {
  it.each([
    // 5 s of a short video, 2 % of a long one, whichever is larger.
    [60_000, 54_999, false],
    [60_000, 55_000, true],
    [600_000, 587_999, false],
    [600_000, 588_000, true],
    [600_000, 700_000, true],
    [0, 55_000, false],
  ])('of %i ms: %i is %s', (durationMs, positionMs, expected) => {
    expect(nearEnd(positionMs, durationMs)).toBe(expected);
  });

  const rows = [
    { startMs: 0, endMs: 5_000 },
    { startMs: 280_000, endMs: 289_000 },
    { startMs: 290_000, endMs: 300_000 },
  ];

  it('starts over from the last sentence when it closes the video', () => {
    expect(startsOver(rows, 2, 300_000)).toBe(true);
    // Its start is 10 s from the end; its end is what closes the video.
    expect(startsOver(rows, 1, 300_000)).toBe(false);
  });

  it('starts over from any sentence that begins in the tail', () => {
    const late = [...rows, { startMs: 299_000, endMs: 300_000 }];
    expect(startsOver(late, 3, 300_000)).toBe(true);
    expect(startsOver(late, 2, 300_000)).toBe(false);
  });

  it('keeps the last sentence of a video that goes on long after it', () => {
    expect(startsOver(rows, 2, 600_000)).toBe(false);
  });

  it('starts over across a silent outro of up to a minute', () => {
    const outro = [
      { startMs: 0, endMs: 5_000 },
      { startMs: 280_000, endMs: 285_000 },
    ];
    // Five minutes with 15 s of outro.
    expect(startsOver(outro, 1, 300_000)).toBe(true);
    expect(startsOver(outro, 1, 345_000)).toBe(true);
    expect(startsOver(outro, 1, 345_001)).toBe(false);
    // Only the last sentence reaches that far.
    expect(startsOver(outro, 0, 60_000)).toBe(false);
  });

  it('keeps the place when there is no sentence or no length', () => {
    expect(startsOver([], 0, 300_000)).toBe(false);
    expect(startsOver(rows, 2, 0)).toBe(false);
  });
});

describe('spokenSegmentIndexAt', () => {
  it('is the last sentence that has started, lit or not', () => {
    expect(spokenSegmentIndexAt(SEGMENTS, -1)).toBe(-1);
    expect(spokenSegmentIndexAt(SEGMENTS, 0)).toBe(0);
    // In the long gap, and after the last sentence.
    expect(spokenSegmentIndexAt(SEGMENTS, 10_000)).toBe(1);
    expect(spokenSegmentIndexAt(SEGMENTS, 999_000)).toBe(SEGMENTS.length - 1);
    expect(spokenSegmentIndexAt([], 5_000)).toBe(-1);
  });
});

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

  it('keeps the last sentence through any gap between segments', () => {
    expect(activeSegmentIndexAt(SEGMENTS, 3_999)).toBe(0);
    expect(activeSegmentIndexAt(SEGMENTS, 9_000)).toBe(1);
    expect(activeSegmentIndexAt(SEGMENTS, 10_000)).toBe(1);
    expect(activeSegmentIndexAt(SEGMENTS, 11_999)).toBe(1);
    expect(activeSegmentIndexAt(SEGMENTS, 12_000)).toBe(2);
    // A short gap (0.5s) holds the same way.
    const close = [
      { id: 'seg_0', startMs: 0, endMs: 4_000, text: 'One' },
      { id: 'seg_4500', startMs: 4_500, endMs: 9_000, text: 'Two' },
    ];
    expect(activeSegmentIndexAt(close, 4_250)).toBe(0);
  });

  it('returns -1 after the last segment ends', () => {
    expect(activeSegmentIndexAt(SEGMENTS, 99_000)).toBe(-1);
    expect(activeSegmentIndexAt(SEGMENTS, 15_000)).toBe(-1);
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

  it('ignores zero-duration samples (metadata not ready)', () => {
    expect(
      isAdJump({ timeMs: 5_000, durationMs: 60_000 }, { timeMs: 9_000, durationMs: 0 }),
    ).toBe(false);
    expect(
      isAdJump({ timeMs: 0, durationMs: 0 }, { timeMs: 100, durationMs: 60_000 }),
    ).toBe(false);
  });
});

describe('isForeignDuration', () => {
  it('compares the reported duration with the stored one', () => {
    expect(isForeignDuration(428_000, 428_900)).toBe(false);
    expect(isForeignDuration(428_000, 430_100)).toBe(true);
    expect(isForeignDuration(428_000, 15_000)).toBe(true);
  });

  it('says nothing while a duration is missing', () => {
    expect(isForeignDuration(428_000, 0)).toBe(false);
    expect(isForeignDuration(0, 15_000)).toBe(false);
  });
});

describe('playerErrorNotice', () => {
  it.each([101, 150])('says the owner blocks embedding for %i', (code) => {
    expect(playerErrorNotice(code)).toEqual({
      text: 'Chủ video không cho phát ngoài YouTube.',
      retry: false,
    });
  });

  it('says a removed or private video is gone', () => {
    expect(playerErrorNotice(100)).toEqual({
      text: 'Video đã bị gỡ hoặc để riêng tư.',
      retry: false,
    });
  });

  it.each([2, 5, 153, 999])('offers another try for %i', (code) => {
    expect(playerErrorNotice(code)).toEqual({
      text: 'Không phát được video này.',
      retry: true,
    });
  });
});

describe('videoWidthCss', () => {
  it('fills the screen width, capping height only on short landscape screens', () => {
    expect(videoWidthCss()).toBe('min(100%, calc(45dvh * 16 / 9))');
  });
});

describe('fullscreenVideoWidthCss', () => {
  it('fits a 16:9 frame inside the viewport (width in portrait, height in landscape)', () => {
    expect(fullscreenVideoWidthCss()).toBe(
      'min(100vw, calc(100dvh * 16 / 9))',
    );
  });
});

describe('watchMainView', () => {
  it('maps player error states through', () => {
    for (const status of ['not-found', 'load-failed', 'mount-failed'] as const) {
      expect(watchMainView({ playerStatus: status, watching: true, segmentCount: 3 })).toBe(
        status,
      );
    }
    expect(
      watchMainView({ playerStatus: 'loading', watching: true, segmentCount: 0 }),
    ).toBe('loading');
  });

  it('shows the sentences as soon as they are known, before the player is', () => {
    expect(
      watchMainView({ playerStatus: 'loading', watching: true, segmentCount: 3 }),
    ).toBe('transcript');
    expect(
      watchMainView({ playerStatus: 'loading', watching: false, segmentCount: 3 }),
    ).toBe('dictation');
  });

  it('shows dictation placeholder outside watch mode', () => {
    expect(
      watchMainView({ playerStatus: 'ready', watching: false, segmentCount: 3 }),
    ).toBe('dictation');
  });

  it('flags an empty transcript instead of loading forever', () => {
    expect(
      watchMainView({ playerStatus: 'ready', watching: true, segmentCount: 0 }),
    ).toBe('empty-transcript');
  });

  it('shows the transcript when ready with segments', () => {
    expect(
      watchMainView({ playerStatus: 'ready', watching: true, segmentCount: 3 }),
    ).toBe('transcript');
  });
});

describe('dictationPreferredSegmentId', () => {
  it('starts dictation at the sentence being watched', () => {
    expect(
      dictationPreferredSegmentId({
        segments: SEGMENTS,
        watchSegmentId: 'seg_4000',
        resumeSegmentId: 'seg_0',
      }),
    ).toBe('seg_4000');
  });

  it('falls back to the resume segment without a watch sentence', () => {
    expect(
      dictationPreferredSegmentId({
        segments: SEGMENTS,
        watchSegmentId: null,
        resumeSegmentId: 'seg_12000',
      }),
    ).toBe('seg_12000');
  });

  it('ignores a stale watch id from another video', () => {
    expect(
      dictationPreferredSegmentId({
        segments: SEGMENTS,
        watchSegmentId: 'seg_other',
        resumeSegmentId: 'seg_0',
      }),
    ).toBe('seg_0');
  });

  it('returns null when neither side has a segment', () => {
    expect(
      dictationPreferredSegmentId({
        segments: SEGMENTS,
        watchSegmentId: null,
        resumeSegmentId: null,
      }),
    ).toBeNull();
  });
});
