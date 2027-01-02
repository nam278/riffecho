import { describe, expect, it } from 'vitest';

import {
  EXTERNAL_SUBTITLE_MIN_VIDEO_HEIGHT,
  EXTERNAL_SUBTITLE_MIN_VIDEO_WIDTH,
  EXTERNAL_SUBTITLE_POPOVER_ANCHOR_OFFSET,
  EXTERNAL_SUBTITLE_POPOVER_WIDTH,
  externalSubtitlePopoverLayout,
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
    focusVisibleWithin: false,
    ...overrides,
  };
}

describe('external subtitle button hover visibility', () => {
  it('hides the button (and its pointer events) when nothing is hovered or focus-visible', () => {
    expect(resolveExternalSubtitleButtonVisibility(visibilityInput())).toBe(
      false,
    );
  });

  it('shows on video hover, button/popover hover and keyboard focus-visible', () => {
    for (const input of [
      visibilityInput({ pointerOverVideo: true }),
      visibilityInput({ buttonHovered: true }),
      visibilityInput({ popoverHovered: true }),
      visibilityInput({ focusVisibleWithin: true }),
    ]) {
      expect(resolveExternalSubtitleButtonVisibility(input)).toBe(true);
    }
  });

  it('does not pin visible for plain focus (video click or mouse-closed popover)', () => {
    // Video focus after a pointer click and focus returned to the button by a
    // mouse close are plain focus, never `:focus-visible` input.
    expect(
      resolveExternalSubtitleButtonVisibility(
        visibilityInput({ focusVisibleWithin: false }),
      ),
    ).toBe(false);
    expect(
      resolveExternalSubtitleButtonVisibility(
        visibilityInput({
          focusVisibleWithin: false,
          popoverOpen: false,
          pointerOverVideo: false,
        }),
      ),
    ).toBe(false);
  });

  it('shows while the pointer is over the video and hides when it leaves', () => {
    expect(
      resolveExternalSubtitleButtonVisibility(
        visibilityInput({ pointerOverVideo: true }),
      ),
    ).toBe(true);
    expect(resolveExternalSubtitleButtonVisibility(visibilityInput())).toBe(
      false,
    );
  });

  it('stays visible while the popover is open even after the pointer leaves the video', () => {
    expect(
      resolveExternalSubtitleButtonVisibility(
        visibilityInput({ popoverOpen: true }),
      ),
    ).toBe(true);
  });

  it('checks pointer coordinates against the video rect edges', () => {
    const rect = { left: 100, top: 50, right: 740, bottom: 410 };
    expect(isPointInExternalSubtitleRect({ x: 100, y: 50 }, rect)).toBe(true);
    expect(isPointInExternalSubtitleRect({ x: 740, y: 410 }, rect)).toBe(true);
    expect(isPointInExternalSubtitleRect({ x: 99, y: 200 }, rect)).toBe(false);
    expect(isPointInExternalSubtitleRect({ x: 500, y: 411 }, rect)).toBe(false);
  });
});

describe('externalSubtitlePopoverLayout', () => {
  const wide = {
    viewportWidth: 1280,
    viewportHeight: 800,
    centerX: 640,
    videoTop: 100,
  };

  it('uses the wider 380px popover centred under the top-center button', () => {
    expect(EXTERNAL_SUBTITLE_POPOVER_WIDTH).toBe(380);
    const layout = externalSubtitlePopoverLayout(wide);
    expect(layout.width).toBe(380);
    expect(layout.left).toBe(450);
    expect(layout.top).toBe(100 + EXTERNAL_SUBTITLE_POPOVER_ANCHOR_OFFSET);
    expect(layout.maxHeight).toBe(380);
  });

  it('clamps left inside the viewport on narrow or off-centre videos', () => {
    const leftEdge = externalSubtitlePopoverLayout({
      ...wide,
      centerX: 100,
    });
    expect(leftEdge.left).toBe(8);

    const rightEdge = externalSubtitlePopoverLayout({
      ...wide,
      centerX: 1200,
    });
    expect(rightEdge.left).toBe(1280 - 8 - 380);

    const narrow = externalSubtitlePopoverLayout({
      ...wide,
      viewportWidth: 360,
      centerX: 180,
    });
    expect(narrow.width).toBe(360 - 16);
    expect(narrow.left).toBe(8);
    expect(narrow.left + narrow.width).toBeLessThanOrEqual(360 - 8);
  });

  it('clamps the top so the popover never overflows the bottom edge', () => {
    const lowVideo = externalSubtitlePopoverLayout({
      ...wide,
      viewportHeight: 500,
      videoTop: 400,
    });
    expect(lowVideo.maxHeight).toBe(300);
    expect(lowVideo.top).toBe(500 - 8 - 300);
    expect(lowVideo.top + lowVideo.maxHeight).toBeLessThanOrEqual(500 - 8);

    const tall = externalSubtitlePopoverLayout({
      ...wide,
      viewportHeight: 400,
      videoTop: 0,
    });
    expect(tall.maxHeight).toBe(240);
    expect(tall.top).toBe(
      Math.min(EXTERNAL_SUBTITLE_POPOVER_ANCHOR_OFFSET, 400 - 8 - 240),
    );
  });
});
