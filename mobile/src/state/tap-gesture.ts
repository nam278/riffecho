/**
 * Tap-gesture classification for mobile word lookup (#210 follow-up,
 * owner 2026-12-13). Android Chrome starts a pan at its ~8px touch slop
 * and then sends `pointercancel` with no `pointerup`, so a tap that
 * drifted a few px used to be dropped ("click mấy phát mới ăn"). Such a
 * cancel still counts as a tap only when the finger barely moved, the
 * press was short (a long-press is a selection, not a tap) and the list
 * really did not scroll — a pan always moves the scroll offset, so
 * reading it after a short settle is what keeps scrolling the transcript
 * from opening the lookup sheet.
 */

/** Furthest drift still treated as a tap when the pointer ends normally. */
export const TAP_MAX_MOVE_PX = 24;
/** Furthest drift accepted for a browser-cancelled (pan-start) gesture. */
export const CANCEL_TAP_MAX_MOVE_PX = 12;
/** Longest press accepted for a cancelled gesture (long-press selects). */
export const CANCEL_TAP_MAX_MS = 500;
/** How long after the cancel the scroll offset is read. */
export const CANCEL_SETTLE_MS = 120;
/** A list that moved more than this was scrolled, not tapped. */
export const CANCEL_SCROLL_MAX_PX = 2;

export type CancelledTapSignals = {
  /** Word resolved at the touch point; '' when the touch missed the text. */
  word: string;
  /** Furthest the finger drifted from the touch point. */
  movePx: number;
  /** Time between touch down and the browser cancelling the gesture. */
  elapsedMs: number;
  /** Scroll offset change of the list around the tapped element. */
  scrollDeltaPx: number;
};

/** Whether a browser-cancelled gesture is a drifted tap rather than a scroll. */
export function isCancelledTap(input: CancelledTapSignals): boolean {
  return (
    input.word !== '' &&
    input.movePx <= CANCEL_TAP_MAX_MOVE_PX &&
    input.elapsedMs <= CANCEL_TAP_MAX_MS &&
    Math.abs(input.scrollDeltaPx) <= CANCEL_SCROLL_MAX_PX
  );
}
