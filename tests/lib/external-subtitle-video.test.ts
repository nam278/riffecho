import { describe, expect, it } from 'vitest';

import {
  EXTERNAL_SUBTITLE_MIN_VIDEO_HEIGHT,
  EXTERNAL_SUBTITLE_MIN_VIDEO_WIDTH,
  isPointInExternalSubtitleRect,
  pickExternalSubtitleVideo,
  resolveExternalSubtitleButtonVisibility,
  type ExternalSubtitleButtonVisibilityInput,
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

function visibilityInput(
  overrides: Partial<ExternalSubtitleButtonVisibilityInput> = {},
): ExternalSubtitleButtonVisibilityInput {
  return {
    pointerOverVideo: false,
    buttonHovered: false,
    popoverHovered: false,
    popoverOpen: false,
    focusWithin: false,
    videoFocused: false,
    ...overrides,
  };
}

describe('external subtitle button hover visibility', () => {
  it('hides the button (and its pointer events) when nothing is hovered or focused', () => {
    expect(resolveExternalSubtitleButtonVisibility(visibilityInput())).toEqual({
      visible: false,
      interactive: false,
    });
  });

  it('shows on video hover, button/popover hover and keyboard focus', () => {
    for (const input of [
      visibilityInput({ pointerOverVideo: true }),
      visibilityInput({ buttonHovered: true }),
      visibilityInput({ popoverHovered: true }),
      visibilityInput({ focusWithin: true }),
      visibilityInput({ videoFocused: true }),
    ]) {
      expect(resolveExternalSubtitleButtonVisibility(input)).toEqual({
        visible: true,
        interactive: true,
      });
    }
  });

  it('stays visible while the popover is open even after the pointer leaves the video', () => {
    expect(
      resolveExternalSubtitleButtonVisibility(
        visibilityInput({ popoverOpen: true }),
      ),
    ).toEqual({ visible: true, interactive: true });
  });

  it('checks pointer coordinates against the video rect edges', () => {
    const rect = { left: 100, top: 50, right: 740, bottom: 410 };
    expect(isPointInExternalSubtitleRect({ x: 100, y: 50 }, rect)).toBe(true);
    expect(isPointInExternalSubtitleRect({ x: 740, y: 410 }, rect)).toBe(true);
    expect(isPointInExternalSubtitleRect({ x: 99, y: 200 }, rect)).toBe(false);
    expect(isPointInExternalSubtitleRect({ x: 500, y: 411 }, rect)).toBe(false);
  });
});
