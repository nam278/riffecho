import { describe, expect, it } from 'vitest';

import {
  PRACTICE_MODES,
  PRACTICE_MODE_CAPABILITIES,
  captionlessMode,
  isPracticeMode,
  playingSegmentId,
  resolveSegmentId,
} from '@/lib/modes';

const SEGMENTS = [
  { id: 'seg_0', startMs: 0, endMs: 1_000 },
  { id: 'seg_1', startMs: 1_200, endMs: 2_000 },
  { id: 'seg_2', startMs: 2_000, endMs: 3_000 },
];

describe('practice modes', () => {
  it('knows the four modes, phrases last', () => {
    expect(PRACTICE_MODES).toEqual(['watch', 'practice', 'dictation', 'phrases']);
  });

  it('exposes phrases as neither drill, dictation nor continuous playback', () => {
    expect(PRACTICE_MODE_CAPABILITIES.phrases).toEqual({
      label: 'Mẫu câu',
      drill: false,
      continuousPlayback: false,
      dictation: false,
      phrases: true,
    });
    expect(isPracticeMode('phrases')).toBe(true);
  });

  it('opens a video without captions in Xem, or in Mẫu câu', () => {
    expect(PRACTICE_MODES.map(captionlessMode)).toEqual([
      'watch',
      'watch',
      'watch',
      'phrases',
    ]);
  });

  it('accepts only the implemented modes', () => {
    expect(isPracticeMode('practice')).toBe(true);
    expect(isPracticeMode('watch')).toBe(true);
    expect(isPracticeMode('dictation')).toBe(true);
    expect(isPracticeMode('shadow')).toBe(false);
    expect(isPracticeMode(null)).toBe(false);
  });

  it('marks only practice as a drill mode', () => {
    expect(PRACTICE_MODE_CAPABILITIES.practice).toMatchObject({
      label: 'Luyện',
      drill: true,
      continuousPlayback: false,
      dictation: false,
    });
    expect(PRACTICE_MODE_CAPABILITIES.watch).toMatchObject({
      label: 'Xem',
      drill: false,
      continuousPlayback: true,
      dictation: false,
    });
  });

  it('exposes dictation as neither drill nor continuous playback', () => {
    expect(PRACTICE_MODE_CAPABILITIES.dictation).toEqual({
      label: 'Nghe chép',
      drill: false,
      continuousPlayback: false,
      dictation: true,
      phrases: false,
    });
  });
});

describe('playingSegmentId', () => {
  it('returns the segment under the clock', () => {
    expect(playingSegmentId(SEGMENTS, 0)).toBe('seg_0');
    expect(playingSegmentId(SEGMENTS, 500)).toBe('seg_0');
    expect(playingSegmentId(SEGMENTS, 1_500)).toBe('seg_1');
  });

  it('switches at the exact start and keeps the previous through a gap', () => {
    expect(playingSegmentId(SEGMENTS, 1_000)).toBe('seg_0');
    expect(playingSegmentId(SEGMENTS, 1_100)).toBe('seg_0');
    expect(playingSegmentId(SEGMENTS, 2_000)).toBe('seg_2');
  });

  it('returns null before the first segment or without a transcript', () => {
    expect(playingSegmentId(SEGMENTS, -1)).toBeNull();
    expect(playingSegmentId(SEGMENTS, Number.NaN)).toBeNull();
    expect(playingSegmentId([], 500)).toBeNull();
    expect(playingSegmentId(null, 500)).toBeNull();
    expect(
      playingSegmentId(
        [{ id: 'seg_1', startMs: 2_000, endMs: 3_000 }],
        1_000,
      ),
    ).toBeNull();
  });

  it('keeps the last segment after its end and the video clock stops', () => {
    expect(playingSegmentId(SEGMENTS, 9_000)).toBe('seg_2');
  });
});

describe('resolveSegmentId', () => {
  const sentences = [
    { id: 'seg_1000', startMs: 1000 },
    { id: 'seg_6000', startMs: 6000 },
    { id: 'seg_11000', startMs: 11_000 },
  ];

  it('keeps an id that still exists', () => {
    expect(resolveSegmentId(sentences, 'seg_6000')).toBe('seg_6000');
  });

  it('maps an id from an older segmentation to the nearest start in time', () => {
    expect(resolveSegmentId(sentences, 'seg_5200')).toBe('seg_6000');
    expect(resolveSegmentId(sentences, 'seg_2900')).toBe('seg_1000');
    expect(resolveSegmentId(sentences, 'seg_99000')).toBe('seg_11000');
  });

  it('gives up on no id, a foreign id or an empty transcript', () => {
    expect(resolveSegmentId(sentences, null)).toBeNull();
    expect(resolveSegmentId(sentences, 'gone')).toBeNull();
    expect(resolveSegmentId([], 'seg_6000')).toBeNull();
  });
});
