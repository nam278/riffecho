import { describe, expect, it } from 'vitest';

import {
  EXTERNAL_SUBTITLE_MIN_VIDEO_HEIGHT,
  EXTERNAL_SUBTITLE_MIN_VIDEO_WIDTH,
  EXTERNAL_SUBTITLE_POPOVER_ANCHOR_OFFSET,
  EXTERNAL_SUBTITLE_POPOVER_WIDTH,
  externalSubtitlePopoverLayout,
  isExternalSubtitlePopoverEventInside,
  isPointInExternalSubtitleRect,
  nextExternalSubtitleInputModality,
  pickExternalSubtitleVideo,
  resolveExternalSubtitleButtonVisibility,
  shouldCloseExternalSubtitleOnEscape,
  shouldShowOnVideoFocus,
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
    videoFocusVisible: false,
    ...overrides,
  };
}

describe('external subtitle video focus modality (#282/#288)', () => {
  it('tracks keyboard navigation vs pointer clicks', () => {
    expect(
      nextExternalSubtitleInputModality('pointer', {
        kind: 'keydown',
        key: 'Tab',
      }),
    ).toBe('keyboard');
    expect(
      nextExternalSubtitleInputModality('pointer', {
        kind: 'keydown',
        key: 'ArrowDown',
      }),
    ).toBe('keyboard');
    expect(
      nextExternalSubtitleInputModality('keyboard', {
        kind: 'keydown',
        key: 'a',
      }),
    ).toBe('keyboard');
    expect(
      nextExternalSubtitleInputModality('keyboard', { kind: 'pointerdown' }),
    ).toBe('pointer');
  });

  it('shows video focus for keyboard modality or genuine focus-visible', () => {
    expect(
      shouldShowOnVideoFocus({ modality: 'keyboard', matchesFocusVisible: false }),
    ).toBe(true);
    expect(
      shouldShowOnVideoFocus({ modality: 'pointer', matchesFocusVisible: false }),
    ).toBe(false);
    expect(
      shouldShowOnVideoFocus({ modality: 'pointer', matchesFocusVisible: true }),
    ).toBe(true);
  });

  it('shows on keyboard-focused video but not on click-focused video', () => {
    expect(
      resolveExternalSubtitleButtonVisibility(
        visibilityInput({ videoFocusVisible: true }),
      ),
    ).toBe(true);
    expect(
      shouldShowOnVideoFocus({
        modality: nextExternalSubtitleInputModality('keyboard', {
          kind: 'pointerdown',
        }),
        matchesFocusVisible: false,
      }),
    ).toBe(false);
    expect(
      resolveExternalSubtitleButtonVisibility(
        visibilityInput({ videoFocusVisible: false }),
      ),
    ).toBe(false);
  });
});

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
      visibilityInput({ videoFocusVisible: true }),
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

describe('external subtitle popover containment and escape (#288)', () => {
  it('treats the button, popover and select portal container as inside', () => {
    const button = { id: 'button' } as unknown as Node;
    const popover = { id: 'popover' } as unknown as Node;
    const selectPortal = { id: 'select-portal' } as unknown as Node;
    const outside = { id: 'outside' } as unknown as Node;
    const base = { button, popover, selectPortal };
    expect(
      isExternalSubtitlePopoverEventInside({ ...base, path: [outside, popover] }),
    ).toBe(true);
    expect(
      isExternalSubtitlePopoverEventInside({ ...base, path: [selectPortal] }),
    ).toBe(true);
    expect(isExternalSubtitlePopoverEventInside({ ...base, path: [button] })).toBe(
      true,
    );
    expect(isExternalSubtitlePopoverEventInside({ ...base, path: [outside] })).toBe(
      false,
    );
    expect(
      isExternalSubtitlePopoverEventInside({
        path: [outside],
        button: null,
        popover: null,
        selectPortal: null,
      }),
    ).toBe(false);
  });

  it('lets an open select menu handle Escape before the popover', () => {
    expect(shouldCloseExternalSubtitleOnEscape(true)).toBe(false);
    expect(shouldCloseExternalSubtitleOnEscape(false)).toBe(true);
  });
});

describe('externalSubtitlePopoverLayout', () => {
  const wide = {
    viewportWidth: 1280,
    viewportHeight: 800,
    centerX: 640,
    videoTop: 100,
  };

  it('uses the wider 480px popover centred under the top-center button', () => {
    expect(EXTERNAL_SUBTITLE_POPOVER_WIDTH).toBe(480);
    const layout = externalSubtitlePopoverLayout(wide);
    expect(layout.width).toBe(480);
    expect(layout.left).toBe(400);
    expect(layout.top).toBe(100 + EXTERNAL_SUBTITLE_POPOVER_ANCHOR_OFFSET);
    // 800 - (100 + 48) - 8 = 644, below the 85vh cap (680).
    expect(layout.maxHeight).toBe(644);
    expect(layout.top + layout.maxHeight).toBeLessThanOrEqual(800 - 8);
  });

  it('takes most of a tall viewport but caps at 85vh and never overflows', () => {
    const tall = externalSubtitlePopoverLayout({ ...wide, videoTop: 0 });
    expect(tall.top).toBe(EXTERNAL_SUBTITLE_POPOVER_ANCHOR_OFFSET);
    expect(tall.maxHeight).toBe(800 * 0.85);
    expect(tall.top + tall.maxHeight).toBeLessThanOrEqual(800 - 8);

    const short = externalSubtitlePopoverLayout({
      ...wide,
      viewportHeight: 400,
      videoTop: 0,
    });
    expect(short.maxHeight).toBe(400 * 0.85);
    expect(short.top + short.maxHeight).toBeLessThanOrEqual(400 - 8);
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
    expect(rightEdge.left).toBe(1280 - 8 - 480);

    const narrow = externalSubtitlePopoverLayout({
      ...wide,
      viewportWidth: 360,
      centerX: 180,
    });
    expect(narrow.width).toBe(360 - 16);
    expect(narrow.left).toBe(8);
    expect(narrow.left + narrow.width).toBeLessThanOrEqual(360 - 8);
  });

  it('clamps the top and height so a low video never overflows the bottom edge', () => {
    const lowVideo = externalSubtitlePopoverLayout({
      ...wide,
      viewportHeight: 500,
      videoTop: 400,
    });
    expect(lowVideo.top).toBe(500 - 8 - 240);
    expect(lowVideo.maxHeight).toBe(240);
    expect(lowVideo.top + lowVideo.maxHeight).toBeLessThanOrEqual(500 - 8);

    const midLow = externalSubtitlePopoverLayout({
      ...wide,
      viewportHeight: 800,
      videoTop: 400,
    });
    expect(midLow.top).toBe(400 + EXTERNAL_SUBTITLE_POPOVER_ANCHOR_OFFSET);
    expect(midLow.maxHeight).toBe(800 - midLow.top - 8);

    const veryLow = externalSubtitlePopoverLayout({
      ...wide,
      viewportHeight: 800,
      videoTop: 700,
    });
    expect(veryLow.top).toBe(800 - 8 - 240);
    expect(veryLow.maxHeight).toBe(240);
    expect(veryLow.top + veryLow.maxHeight).toBe(800 - 8);
  });

  it('handles a tiny viewport without negative sizes', () => {
    const tiny = externalSubtitlePopoverLayout({
      viewportWidth: 100,
      viewportHeight: 120,
      centerX: 50,
      videoTop: 40,
    });
    expect(tiny.width).toBe(84);
    expect(tiny.top).toBe(8);
    expect(tiny.maxHeight).toBe(120 * 0.85);
    expect(tiny.left).toBe(8);
    expect(tiny.top + tiny.maxHeight).toBeLessThanOrEqual(120 - 8);
  });
});
