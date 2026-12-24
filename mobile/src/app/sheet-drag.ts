/**
 * Decisions of dragging a bottom sheet down to close it (mobile spec
 * §6.8), ported from the VMS mobile reference (owner request
 * 2026-12-24). The release speed is `releaseVelocity` of `app/swipe.ts`.
 */

const SLOP_PX = 8;
const CLOSE_SHARE = 0.25;
/** px per ms. */
const FLICK_VELOCITY = 0.5;
/** A flick shorter than this is a wobble. */
const FLICK_MIN_PX = 16;
const MAX_STRETCH_PX = 12;

/**
 * Decided once per gesture. The header takes any vertical pull; the body
 * only a downward one, and only with its scroll at the top.
 */
export function decideSheetDrag({
  dx,
  dy,
  fromHeader,
  atTop,
}: {
  dx: number;
  dy: number;
  fromHeader: boolean;
  atTop: boolean;
}): 'wait' | 'drag' | 'ignore' {
  if (Math.hypot(dx, dy) < SLOP_PX) {
    return 'wait';
  }
  if (Math.abs(dy) <= Math.abs(dx)) {
    return 'ignore';
  }
  return fromHeader || (dy > 0 && atTop) ? 'drag' : 'ignore';
}

/** `distance` and `velocity` are positive downwards. */
export function shouldCloseSheet({
  distance,
  height,
  velocity,
}: {
  distance: number;
  height: number;
  velocity: number;
}): boolean {
  if (velocity >= FLICK_VELOCITY) {
    return distance >= FLICK_MIN_PX;
  }
  return velocity > -FLICK_VELOCITY / 2 && distance > height * CLOSE_SHARE;
}

/** How far an upward pull of `distance` moves the top edge: less and less. */
export function stretchSheet(distance: number): number {
  return MAX_STRETCH_PX * (1 - 1 / (1 + distance / 40));
}
