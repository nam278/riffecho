import { describe, expect, it } from 'vitest';

import type { Segment } from '@riff/lib/messages';

import {
  activeSegmentIndexAt,
  dictationPreferredSegmentId,
  isAdJump,
  isForeignDuration,
  playerErrorNotice,
  seekTargetMs,
  shouldAutoScroll,
  fullscreenVideoWidthCss,
  videoWidthCss,
  watchMainView,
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

  it('returns -1 inside a long gap between segments', () => {
    expect(activeSegmentIndexAt(SEGMENTS, 10_000)).toBe(-1);
  });

  it('keeps the last sentence through a short gap', () => {
    const close = [
      { id: 'seg_0', startMs: 0, endMs: 4_000, text: 'One' },
      { id: 'seg_5500', startMs: 5_500, endMs: 9_000, text: 'Two' },
    ];
    expect(activeSegmentIndexAt(close, 4_000)).toBe(0);
    expect(activeSegmentIndexAt(close, 5_499)).toBe(0);
    expect(activeSegmentIndexAt(close, 5_500)).toBe(1);
    expect(activeSegmentIndexAt(close, 9_000)).toBe(-1);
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
  it('caps the video at 24dvh tall (no collapsed thumb state)', () => {
    expect(videoWidthCss()).toBe('min(100%, calc(24dvh * 16 / 9))');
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
