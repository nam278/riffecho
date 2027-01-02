/**
 * Pure target-video selection for external subtitles (issue #282).
 *
 * Each frame picks the best `<video>` it can see: hidden, transparent,
 * off-screen and very small videos are ignored, a playing video beats a paused
 * one, and the largest remaining area wins (ties keep document order).
 */

export const EXTERNAL_SUBTITLE_MIN_VIDEO_WIDTH = 120;
export const EXTERNAL_SUBTITLE_MIN_VIDEO_HEIGHT = 68;

export type ExternalSubtitleVideoCandidate<T> = {
  video: T;
  width: number;
  height: number;
  /** `getComputedStyle(video).display`. */
  display: string;
  /** `getComputedStyle(video).visibility`. */
  visibility: string;
  /** `getComputedStyle(video).opacity` as a number. */
  opacity: number;
  /** The video rect intersects the frame viewport. */
  intersectsViewport: boolean;
  playing: boolean;
};

function isUsable(candidate: ExternalSubtitleVideoCandidate<unknown>): boolean {
  return (
    candidate.width >= EXTERNAL_SUBTITLE_MIN_VIDEO_WIDTH &&
    candidate.height >= EXTERNAL_SUBTITLE_MIN_VIDEO_HEIGHT &&
    candidate.display !== 'none' &&
    candidate.visibility !== 'hidden' &&
    candidate.visibility !== 'collapse' &&
    candidate.opacity > 0 &&
    candidate.intersectsViewport
  );
}

function pickLargest<T>(
  candidates: readonly ExternalSubtitleVideoCandidate<T>[],
): T | null {
  let best: ExternalSubtitleVideoCandidate<T> | null = null;
  let bestArea = 0;
  for (const candidate of candidates) {
    const area = candidate.width * candidate.height;
    if (best === null || area > bestArea) {
      best = candidate;
      bestArea = area;
    }
  }
  return best === null ? null : best.video;
}

export function pickExternalSubtitleVideo<T>(
  candidates: readonly ExternalSubtitleVideoCandidate<T>[],
): T | null {
  const usable = candidates.filter(isUsable);
  if (usable.length === 0) {
    return null;
  }
  const playing = usable.filter((candidate) => candidate.playing);
  return pickLargest(playing.length > 0 ? playing : usable);
}

export type ExternalSubtitleRect = {
  left: number;
  top: number;
  right: number;
  bottom: number;
};

/** Whether a viewport pointer point is inside the video's rect (inclusive). */
export function isPointInExternalSubtitleRect(
  point: { x: number; y: number },
  rect: ExternalSubtitleRect,
): boolean {
  return (
    point.x >= rect.left &&
    point.x <= rect.right &&
    point.y >= rect.top &&
    point.y <= rect.bottom
  );
}

export type ExternalSubtitleInputModality = 'keyboard' | 'pointer';

/**
 * Keyboard navigation (Tab / arrow keys) marks the modality keyboard; every
 * pointerdown returns it to pointer so click focus never pins the tile.
 */
export function nextExternalSubtitleInputModality(
  current: ExternalSubtitleInputModality,
  event: { kind: 'keydown'; key: string } | { kind: 'pointerdown' },
): ExternalSubtitleInputModality {
  if (event.kind === 'pointerdown') {
    return 'pointer';
  }
  return event.key === 'Tab' || event.key.startsWith('Arrow')
    ? 'keyboard'
    : current;
}

/**
 * A focused video shows the tile only for keyboard input or a genuine
 * `:focus-visible`; focus caused by clicking the video stays hidden once the
 * pointer leaves.
 */
export function shouldShowOnVideoFocus(input: {
  modality: ExternalSubtitleInputModality;
  matchesFocusVisible: boolean;
}): boolean {
  return input.modality === 'keyboard' || input.matchesFocusVisible;
}

export type ExternalSubtitleButtonVisibilityInput = {
  /** Pointer is over the video rectangle (button sits inside it). */
  pointerOverVideo: boolean;
  buttonHovered: boolean;
  popoverHovered: boolean;
  popoverOpen: boolean;
  /**
   * Genuine keyboard `:focus-visible` is on the button or inside the popover.
   * Plain focus (mouse click on the video or button, or focus returned after
   * closing the popover with the mouse) must never pin the tile visible.
   */
  focusVisibleWithin: boolean;
  /**
   * The video itself has keyboard/focus-visible focus (see
   * `shouldShowOnVideoFocus`); click-focused video leaves this false.
   */
  videoFocusVisible: boolean;
};

/**
 * The floating "Phụ đề" tile hides while the pointer is away from the video.
 * It stays shown while hovered, while the popover is open, for genuine
 * keyboard `:focus-visible` on the button/popover, and for keyboard focus on
 * the video itself. A hidden tile also gets `pointer-events: none` so it never
 * intercepts clicks on the page; the subtitle overlay itself is independent
 * of this visibility.
 */
export function resolveExternalSubtitleButtonVisibility(
  input: ExternalSubtitleButtonVisibilityInput,
): boolean {
  return (
    input.pointerOverVideo ||
    input.buttonHovered ||
    input.popoverHovered ||
    input.popoverOpen ||
    input.focusVisibleWithin ||
    input.videoFocusVisible
  );
}

/**
 * Outside-click containment for the shadow-root popover (#288): events inside
 * the popover, the button or the select portal container (a sibling inside the
 * shadow root because portaled menus leave the popover DOM) stay inside.
 */
export function isExternalSubtitlePopoverEventInside(input: {
  path: readonly EventTarget[];
  button: Node | null;
  popover: Node | null;
  selectPortal: Node | null;
}): boolean {
  return [input.button, input.popover, input.selectPortal].some(
    (node) => node !== null && input.path.includes(node),
  );
}

/** Escape closes an open select menu first; only then the popover. */
export function shouldCloseExternalSubtitleOnEscape(
  selectMenuOpen: boolean,
): boolean {
  return !selectMenuOpen;
}

/**
 * Popover geometry (#287, #288 owner tweaks): a 480px popover anchored below
 * the top-center floating button, clamped inside the viewport on all sides.
 * Max height takes most of the viewport below the anchor (≤85vh) while always
 * leaving the viewport padding at the bottom; the content itself scrolls.
 */
export const EXTERNAL_SUBTITLE_POPOVER_WIDTH = 480;
export const EXTERNAL_SUBTITLE_POPOVER_MIN_HEIGHT = 240;
export const EXTERNAL_SUBTITLE_POPOVER_MAX_VIEWPORT_FRACTION = 0.85;
export const EXTERNAL_SUBTITLE_POPOVER_VIEWPORT_PADDING = 8;
/** Button top inset + 32px button height + 8px gap below the button. */
export const EXTERNAL_SUBTITLE_POPOVER_ANCHOR_OFFSET = 8 + 32 + 8;

export type ExternalSubtitlePopoverLayoutInput = {
  viewportWidth: number;
  viewportHeight: number;
  /** Centre of the top-center floating button in viewport px. */
  centerX: number;
  /** Video top edge in viewport px; the button sits 8px below it. */
  videoTop: number;
};

export type ExternalSubtitlePopoverLayout = {
  width: number;
  maxHeight: number;
  left: number;
  top: number;
};

export function externalSubtitlePopoverLayout(
  input: ExternalSubtitlePopoverLayoutInput,
): ExternalSubtitlePopoverLayout {
  const padding = EXTERNAL_SUBTITLE_POPOVER_VIEWPORT_PADDING;
  const viewportWidth = Math.max(0, input.viewportWidth);
  const viewportHeight = Math.max(0, input.viewportHeight);
  const width = Math.max(
    0,
    Math.min(EXTERNAL_SUBTITLE_POPOVER_WIDTH, viewportWidth - padding * 2),
  );
  const maxLeft = Math.max(padding, viewportWidth - padding - width);
  const left = Math.min(
    Math.max(padding, input.centerX - width / 2),
    maxLeft,
  );
  // Keep a minimum usable height below the anchor by shifting a low popover
  // up only when the viewport ends before that minimum.
  const maxTop = Math.max(
    padding,
    viewportHeight - padding - EXTERNAL_SUBTITLE_POPOVER_MIN_HEIGHT,
  );
  const top = Math.min(
    Math.max(padding, input.videoTop + EXTERNAL_SUBTITLE_POPOVER_ANCHOR_OFFSET),
    maxTop,
  );
  const availableBelow = Math.max(0, viewportHeight - top - padding);
  const preferred = Math.min(
    viewportHeight * EXTERNAL_SUBTITLE_POPOVER_MAX_VIEWPORT_FRACTION,
    availableBelow,
  );
  const maxHeight = Math.max(0, Math.min(preferred, availableBelow));
  return { width, maxHeight, left, top };
}
