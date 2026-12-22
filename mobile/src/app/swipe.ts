/**
 * Decisions of dragging a screen sideways: to the next tab, or back.
 * Ported from the VMS mobile reference (owner-directed 2026-12-22).
 */

export type SwipeDirection = 'left' | 'right';

/** Position samples for a drag's release velocity, in px per ms. */
export type DragSample = { time: number; position: number };

/** How far a finger moves before the direction is decided. */
const LOCK_PX = 10;
/** Sideways has to beat up and down by this much, so a sloppy scroll stays a scroll. */
const SIDEWAYS_RATIO = 1.5;
/** Left-edge back zone on iOS/Android when the system gesture does not take the touch itself. */
const EDGE_PX = 24;
const COMMIT_SHARE = 0.25;
/** px per ms. */
const FLICK_VELOCITY = 0.5;
const FLICK_MIN_PX = 30;
/** Speed is taken over the end of the movement. */
const VELOCITY_WINDOW_MS = 100;

export function lockSwipe(
  dx: number,
  dy: number,
): 'wait' | 'swipe' | 'ignore' {
  if (Math.max(Math.abs(dx), Math.abs(dy)) < LOCK_PX) {
    return 'wait';
  }
  return Math.abs(dx) > Math.abs(dy) * SIDEWAYS_RATIO ? 'swipe' : 'ignore';
}

export function releaseVelocity(samples: readonly DragSample[]): number {
  const last = samples.at(-1);
  if (last === undefined) return 0;
  const first = samples.find(
    (sample) => last.time - sample.time <= VELOCITY_WINDOW_MS,
  );
  return first !== undefined && last.time > first.time
    ? (last.position - first.position) / (last.time - first.time)
    : 0;
}

/** `distance` and `velocity` are signed along the screen. A flick back the other way cancels. */
export function shouldCommit({
  distance,
  width,
  velocity,
}: {
  distance: number;
  width: number;
  velocity: number;
}): boolean {
  const along = velocity * Math.sign(distance);
  if (along <= -FLICK_VELOCITY) return false;
  return (
    Math.abs(distance) > width * COMMIT_SHARE ||
    (along >= FLICK_VELOCITY && Math.abs(distance) > FLICK_MIN_PX)
  );
}

/**
 * A left-edge drag right goes back through the visited tab history on iOS
 * and Android when the system gesture does not take the touch itself.
 * Android's system edge gesture still triggers the same back stack through
 * `window.__riffBack`; the right edge dragged left opens the next tab when
 * there is one. A right edge at the last tab simply resists.
 */
export const isLeftEdge = (x: number, platform: string) =>
  (platform === 'ios' || platform === 'android') && x < EDGE_PX;

/**
 * What uses a sideways drag itself. `data-own-drag` marks the app's own
 * controls (video fullscreen, the tab bar); `[role="dialog"]` keeps in-app
 * sheets from dragging the screen behind them (they render inside the
 * surface here, unlike the reference's portals).
 */
const OWN_DRAG =
  '[data-own-drag], [role="dialog"], [role="slider"], input[type="range"], video[controls]';
const TEXT_FIELD = 'input, textarea, [contenteditable="true"]';

export function ownsDrag(target: Element, surface: Element): boolean {
  for (
    let element: Element | null = target;
    element !== null && element !== surface;
    element = element.parentElement
  ) {
    if (element.matches(OWN_DRAG) || element.matches(TEXT_FIELD)) {
      return true;
    }
    if (
      element.scrollWidth > element.clientWidth &&
      /auto|scroll/.test(getComputedStyle(element).overflowX)
    ) {
      return true;
    }
  }
  return false;
}
