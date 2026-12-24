/**
 * A bottom sheet following the finger down (mobile spec §6.8), ported
 * from the VMS mobile reference (owner request 2026-12-24). It starts
 * anywhere on the header, or on the body while that is scrolled to its
 * top; only `transform` and the backdrop's opacity are written.
 */
import { useEffect, useRef, type RefObject } from 'react';

import {
  decideSheetDrag,
  shouldCloseSheet,
  stretchSheet,
} from '@/app/sheet-drag';
import { releaseVelocity, type DragSample } from '@/app/swipe';

const SETTLE_MS = 240;
export const SHEET_SLIDE_MS = 200;
/** A drag's own click comes within this; a later one is a tap. */
const CLICK_AFTER_DRAG_MS = 50;
const EASING = 'cubic-bezier(0.32, 0.72, 0, 1)';
/** What a finger moving on these means is their own business. */
const OWN_GESTURE =
  'input, textarea, select, [contenteditable="true"], [role="slider"], [data-sheet-footer], [data-no-sheet-drag]';

type Gesture = {
  x: number;
  y: number;
  fromHeader: boolean;
  atTop: boolean;
  dragging: boolean;
  /** How far down the sheet already was when the drag took hold. */
  from: number;
  samples: DragSample[];
};

export const prefersReducedMotion = (): boolean =>
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;

function place(
  panel: HTMLElement,
  backdrop: HTMLElement,
  offset: number,
  up: number,
  ms: number,
): void {
  const height = panel.offsetHeight || window.innerHeight;
  const transition =
    ms === 0 || prefersReducedMotion()
      ? 'none'
      : `transform ${ms}ms ${EASING}, opacity ${ms}ms ${EASING}`;
  panel.style.transition = transition;
  backdrop.style.transition = transition;
  // Pulled up it stretches from its bottom edge, so no gap opens below it.
  panel.style.transformOrigin = 'bottom';
  panel.style.transform =
    up > 0
      ? `scaleY(${1 + up / height})`
      : `translate3d(0, ${offset}px, 0)`;
  backdrop.style.opacity = String(Math.max(0, 1 - offset / height));
}

/** The rest of the way out, from wherever the finger left the sheet. */
export function slideSheetAway(
  panel: HTMLElement,
  backdrop: HTMLElement,
): void {
  panel.style.pointerEvents = 'none';
  place(
    panel,
    backdrop,
    panel.offsetHeight || window.innerHeight,
    0,
    SHEET_SLIDE_MS,
  );
}

/** Takes back everything a drag wrote, so the exit animation can play. */
export function releaseSheetStyles(
  panel: HTMLElement,
  backdrop: HTMLElement,
): void {
  for (const element of [panel, backdrop]) {
    element.style.animation = '';
    element.style.transition = '';
    element.style.transform = '';
    element.style.opacity = '';
  }
}

/** Text picked inside the sheet: a moving finger is stretching it. */
function selectsInside(panel: Element): boolean {
  const selection = window.getSelection();
  return (
    selection !== null &&
    !selection.isCollapsed &&
    (panel.contains(selection.anchorNode) ||
      panel.contains(selection.focusNode))
  );
}

function isScrolledToTop(target: Element, panel: Element): boolean {
  for (
    let element: Element | null = target;
    element !== null && element !== panel;
    element = element.parentElement
  ) {
    if (element.scrollTop > 0) return false;
  }
  return true;
}

/** The click a browser may still send for the finger that dragged. */
function swallowDragClick(): void {
  const swallow = (event: Event) => {
    done();
    event.preventDefault();
    event.stopPropagation();
  };
  const done = () => {
    window.removeEventListener('click', swallow, true);
    window.clearTimeout(timer);
  };
  // On the window, and not tied to the sheet: it may be gone by then.
  window.addEventListener('click', swallow, true);
  const timer = window.setTimeout(done, CLICK_AFTER_DRAG_MS);
}

export function useSheetDrag(
  panelRef: RefObject<HTMLElement | null>,
  backdropRef: RefObject<HTMLElement | null>,
  sheet: { isClosing: () => boolean; dismiss: () => void },
): void {
  const sheetRef = useRef(sheet);
  sheetRef.current = sheet;

  useEffect(() => {
    const panel = panelRef.current;
    const backdrop = backdropRef.current;
    if (panel === null || backdrop === null) return;
    let gesture: Gesture | null = null;
    let detach = () => {};
    let rest: number | undefined;

    const settle = () => {
      if (gesture?.dragging && !sheetRef.current.isClosing()) {
        place(panel, backdrop, 0, 0, SETTLE_MS);
        rest = window.setTimeout(() => {
          for (const element of [panel, backdrop]) {
            element.style.transition = '';
            element.style.transform = '';
            element.style.opacity = '';
          }
        }, SETTLE_MS);
      }
      gesture = null;
    };

    const handleStart = (event: TouchEvent) => {
      const touch = event.touches[0];
      const target = event.target;
      if (sheetRef.current.isClosing()) return;
      if (
        event.touches.length > 1 ||
        touch === undefined ||
        !(target instanceof Element) ||
        target.closest(OWN_GESTURE) !== null ||
        selectsInside(panel)
      ) {
        settle();
        return;
      }
      listen(target);
      gesture = {
        x: touch.clientX,
        y: touch.clientY,
        fromHeader:
          target === panel || target.closest('[data-sheet-header]') !== null,
        atTop: isScrolledToTop(target, panel),
        dragging: false,
        from: 0,
        samples: [{ time: event.timeStamp, position: touch.clientY }],
      };
    };

    const handleMove = (event: TouchEvent) => {
      const touch = event.touches[0];
      if (gesture === null || touch === undefined) return;
      if (sheetRef.current.isClosing()) {
        gesture = null;
        return;
      }
      if (event.touches.length > 1 || selectsInside(panel)) {
        settle();
        return;
      }
      const dx = touch.clientX - gesture.x;
      const dy = touch.clientY - gesture.y;
      if (!gesture.dragging) {
        const state = decideSheetDrag({
          dx,
          dy,
          fromHeader: gesture.fromHeader,
          atTop: gesture.atTop,
        });
        if (state === 'ignore') {
          gesture = null;
          return;
        }
        if (state === 'wait') {
          // Or iOS starts rubber banding and the pull can no longer be taken.
          if (event.cancelable && gesture.atTop && dy > Math.abs(dx)) {
            event.preventDefault();
          }
          return;
        }
        gesture.dragging = true;
        window.clearTimeout(rest);
        // Caught on its way back: carry on from where it is.
        gesture.from = new DOMMatrixReadOnly(
          getComputedStyle(panel).transform || 'none',
        ).m42;
        // The entry animation would hold what is written from here on.
        panel.style.animation = 'none';
        backdrop.style.animation = 'none';
      }
      if (event.cancelable) event.preventDefault();
      gesture.samples.push({ time: event.timeStamp, position: touch.clientY });
      const down = gesture.from + dy;
      place(
        panel,
        backdrop,
        Math.max(0, down),
        down < 0 ? stretchSheet(-down) : 0,
        0,
      );
    };

    const handleEnd = (event: TouchEvent) => {
      const touch = event.changedTouches[0];
      if (!gesture?.dragging || touch === undefined) {
        gesture = null;
        return;
      }
      // Stops the browser from making a click of this finger.
      if (event.cancelable) event.preventDefault();
      swallowDragClick();
      gesture.samples.push({ time: event.timeStamp, position: touch.clientY });
      const close = shouldCloseSheet({
        distance: gesture.from + touch.clientY - gesture.y,
        height: panel.offsetHeight || window.innerHeight,
        velocity: releaseVelocity(gesture.samples),
      });
      if (close) {
        gesture = null;
        sheetRef.current.dismiss();
      } else {
        settle();
      }
    };

    // On the touched element: its events stop bubbling here once a result
    // or a new message replaces it.
    const listen = (target: Element) => {
      detach();
      const element = target as HTMLElement;
      element.addEventListener('touchmove', handleMove, { passive: false });
      element.addEventListener('touchend', handleEnd);
      element.addEventListener('touchcancel', settle);
      detach = () => {
        element.removeEventListener('touchmove', handleMove);
        element.removeEventListener('touchend', handleEnd);
        element.removeEventListener('touchcancel', settle);
      };
    };

    // The browser settles at touch start whether a move can be cancelled, so
    // a cancelling listener has to be in place before the finger lands.
    const cancellable = () => {};

    panel.addEventListener('touchstart', handleStart, { passive: true });
    panel.addEventListener('touchmove', cancellable, { passive: false });
    // Rotation and the keyboard both resize the screen under the finger.
    window.addEventListener('resize', settle);
    window.visualViewport?.addEventListener('resize', settle);
    return () => {
      window.clearTimeout(rest);
      detach();
      panel.removeEventListener('touchstart', handleStart);
      panel.removeEventListener('touchmove', cancellable);
      window.removeEventListener('resize', settle);
      window.visualViewport?.removeEventListener('resize', settle);
    };
  }, [backdropRef, panelRef]);
}
