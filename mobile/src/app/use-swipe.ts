/**
 * Horizontal drag across a screen's content, ported from the VMS mobile
 * reference (owner-directed 2026-12-22): the surface follows the finger
 * and runs what `plan` decides on release. Only `transform` is written,
 * and nothing is left on it at rest.
 */
import { Capacitor } from '@capacitor/core';
import { useEffect, useRef, type RefObject } from 'react';

import {
  isSystemEdge,
  lockSwipe,
  ownsDrag,
  releaseVelocity,
  shouldCommit,
  type DragSample,
  type SwipeDirection,
} from '@/app/swipe';

/** What a drag does: run something, only give way and spring back, or nothing at all. */
export type SwipeMove = { run: () => void } | 'resist' | null;

export type SwipePlan = (direction: SwipeDirection, startX: number) => SwipeMove;

const OUT_MS = 80;
const IN_MS = 160;
const SETTLE_MS = 200;
/** A screen change from a drag arrives a moment after it is asked for. */
const CHANGE_MS = 40;
const RESIST_SHARE = 0.25;
/** A drag's own click comes within this; a later one is a tap. */
const CLICK_AFTER_DRAG_MS = 50;
const EASING = 'cubic-bezier(0.32, 0.72, 0, 1)';

type Gesture = {
  x: number;
  y: number;
  state: 'wait' | 'swipe' | 'ignore';
  direction: SwipeDirection;
  move: SwipeMove;
  samples: DragSample[];
};

export function useSwipe(
  ref: RefObject<HTMLElement | null>,
  plan: SwipePlan,
): void {
  const planRef = useRef(plan);
  planRef.current = plan;

  useEffect(() => {
    const surface = ref.current;
    if (surface === null) return;
    let gesture: Gesture | null = null;
    let busy = false;
    let swallowClick = false;
    let detach = () => {};
    const timers = new Set<number>();
    const later = (task: () => void, ms: number) => {
      const timer = window.setTimeout(() => {
        timers.delete(timer);
        task();
      }, ms);
      timers.add(timer);
    };

    const reduced = () =>
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const width = () => surface.offsetWidth || window.innerWidth;
    const place = (offset: number, ms: number) => {
      surface.style.transition =
        ms === 0 || reduced() ? 'none' : `transform ${ms}ms ${EASING}`;
      surface.style.transform = `translate3d(${offset}px, 0, 0)`;
    };
    const rest = () => {
      surface.style.transition = '';
      surface.style.transform = '';
      busy = false;
    };
    const slideTo = (offset: number, ms: number) => {
      busy = true;
      if (reduced()) {
        rest();
        return;
      }
      place(offset, ms);
      if (offset === 0) {
        later(rest, ms);
      }
    };
    const settle = () => {
      if (gesture?.state === 'swipe') {
        slideTo(0, SETTLE_MS);
      }
      gesture = null;
    };

    const commit = (move: { run: () => void }, direction: SwipeDirection) => {
      if (reduced()) {
        rest();
        move.run();
        return;
      }
      const side = direction === 'right' ? 1 : -1;
      slideTo(side * width(), OUT_MS);
      later(() => {
        move.run();
        later(() => {
          place(-side * width(), 0);
          // Read, so the start is laid out before the transition is set.
          void surface.offsetWidth;
          slideTo(0, IN_MS);
        }, CHANGE_MS);
      }, OUT_MS);
    };

    const handleStart = (event: TouchEvent) => {
      const touch = event.touches[0];
      const target = event.target;
      if (
        busy ||
        touch === undefined ||
        event.touches.length > 1 ||
        !(target instanceof Element) ||
        isSystemEdge(touch.clientX, window.innerWidth, Capacitor.getPlatform()) ||
        ownsDrag(target, surface)
      ) {
        settle();
        return;
      }
      listen(target);
      gesture = {
        x: touch.clientX,
        y: touch.clientY,
        state: 'wait',
        direction: 'right',
        move: null,
        samples: [],
      };
    };

    const handleMove = (event: TouchEvent) => {
      if (!gesture || gesture.state === 'ignore') {
        return;
      }
      if (event.touches.length > 1) {
        settle();
        return;
      }
      const touch = event.touches[0];
      if (touch === undefined) return;
      const dx = touch.clientX - gesture.x;
      if (gesture.state === 'wait') {
        const state = lockSwipe(dx, touch.clientY - gesture.y);
        if (state === 'wait') {
          return;
        }
        gesture.direction = dx > 0 ? 'right' : 'left';
        gesture.move =
          state === 'swipe'
            ? planRef.current(gesture.direction, gesture.x)
            : null;
        gesture.state = gesture.move ? 'swipe' : 'ignore';
        if (!gesture.move) {
          return;
        }
      }
      gesture.samples.push({ time: event.timeStamp, position: touch.clientX });
      const offset =
        gesture.direction === 'right' ? Math.max(0, dx) : Math.min(0, dx);
      place(gesture.move === 'resist' ? offset * RESIST_SHARE : offset, 0);
    };

    const handleEnd = (event: TouchEvent) => {
      if (gesture?.state !== 'swipe') {
        gesture = null;
        return;
      }
      const { x, direction, move, samples } = gesture;
      const touch = event.changedTouches[0];
      if (touch === undefined) {
        settle();
        return;
      }
      samples.push({ time: event.timeStamp, position: touch.clientX });
      swallowClick = true;
      later(() => {
        swallowClick = false;
      }, CLICK_AFTER_DRAG_MS);
      const distance = touch.clientX - x;
      const onward = direction === 'right' ? distance > 0 : distance < 0;
      if (
        move &&
        move !== 'resist' &&
        onward &&
        shouldCommit({
          distance,
          width: width(),
          velocity: releaseVelocity(samples),
        })
      ) {
        gesture = null;
        commit(move, direction);
      } else {
        settle();
      }
    };

    // On the touched element: its events stop bubbling here once a loading
    // tile or a refreshed row replaces it.
    const listen = (target: Element) => {
      detach();
      const element = target as HTMLElement;
      element.addEventListener('touchmove', handleMove, { passive: true });
      element.addEventListener('touchend', handleEnd);
      element.addEventListener('touchcancel', settle);
      detach = () => {
        element.removeEventListener('touchmove', handleMove);
        element.removeEventListener('touchend', handleEnd);
        element.removeEventListener('touchcancel', settle);
      };
    };

    const handleClick = (event: Event) => {
      if (swallowClick) {
        swallowClick = false;
        event.preventDefault();
        event.stopPropagation();
      }
    };

    surface.addEventListener('touchstart', handleStart, { passive: true });
    surface.addEventListener('click', handleClick, true);
    window.addEventListener('resize', settle);
    return () => {
      timers.forEach((timer) => window.clearTimeout(timer));
      rest();
      surface.removeEventListener('touchstart', handleStart);
      detach();
      surface.removeEventListener('click', handleClick, true);
      window.removeEventListener('resize', settle);
    };
  }, [ref]);
}
