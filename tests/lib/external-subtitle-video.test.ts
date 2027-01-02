import { describe, expect, it } from 'vitest';

import {
  EXTERNAL_SUBTITLE_MIN_VIDEO_HEIGHT,
  EXTERNAL_SUBTITLE_MIN_VIDEO_WIDTH,
  pickExternalSubtitleVideo,
  type ExternalSubtitleVideoCandidate,
} from '@/lib/external-subtitle-video';

function candidate(
  id: string,
  overrides: Partial<ExternalSubtitleVideoCandidate<string>> = {},
): ExternalSubtitleVideoCandidate<string> {
  return {
    video: id,
    width: 640,
    height: 360,
    display: 'block',
    visibility: 'visible',
    opacity: 1,
    intersectsViewport: true,
    playing: false,
    ...overrides,
  };
}

describe('pickExternalSubtitleVideo', () => {
  it('picks the largest visible video', () => {
    expect(
      pickExternalSubtitleVideo([
        candidate('small', { width: 320, height: 180 }),
        candidate('large', { width: 1280, height: 720 }),
        candidate('medium', { width: 640, height: 360 }),
      ]),
    ).toBe('large');
  });

  it('prefers a playing video over a larger paused one', () => {
    expect(
      pickExternalSubtitleVideo([
        candidate('big-paused', { width: 1920, height: 1080 }),
        candidate('small-playing', {
          width: 480,
          height: 270,
          playing: true,
        }),
      ]),
    ).toBe('small-playing');
  });

  it('ignores hidden, transparent, offscreen and tiny videos', () => {
    expect(
      pickExternalSubtitleVideo([
        candidate('hidden', { display: 'none' }),
        candidate('invisible', { visibility: 'hidden' }),
        candidate('transparent', { opacity: 0 }),
        candidate('offscreen', { intersectsViewport: false }),
        candidate('tiny', {
          width: EXTERNAL_SUBTITLE_MIN_VIDEO_WIDTH - 1,
          height: EXTERNAL_SUBTITLE_MIN_VIDEO_HEIGHT,
        }),
        candidate('too-short', {
          width: EXTERNAL_SUBTITLE_MIN_VIDEO_WIDTH,
          height: EXTERNAL_SUBTITLE_MIN_VIDEO_HEIGHT - 1,
        }),
        candidate('ok'),
      ]),
    ).toBe('ok');
  });

  it('returns null when nothing usable is on screen', () => {
    expect(pickExternalSubtitleVideo([])).toBeNull();
    expect(
      pickExternalSubtitleVideo([candidate('hidden', { display: 'none' })]),
    ).toBeNull();
  });

  it('keeps document order on ties', () => {
    expect(
      pickExternalSubtitleVideo([
        candidate('first'),
        candidate('second'),
      ]),
    ).toBe('first');
  });
});
