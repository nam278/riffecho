/**
 * Keeps a lookup card anchored to the live viewport rect of the text or
 * element it was opened from. The numeric `LookupAnchor` is captured once;
 * `anchor.getRect` recomputes it after page/transcript scroll or a window
 * resize (UI-only, never persisted). Event-driven — no polling.
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';

import type { LookupAnchor } from '@/lib/lookup';

const ANCHOR_LAYOUT_EVENT = 'riff-lookup-anchor-layout';
const EPSILON = 0.5;

function plain(anchor: LookupAnchor): LookupAnchor {
  return {
    left: anchor.left,
    top: anchor.top,
    right: anchor.right,
    bottom: anchor.bottom,
  };
}

function sameRect(a: LookupAnchor, b: LookupAnchor): boolean {
  return (
    Math.abs(a.left - b.left) < EPSILON &&
    Math.abs(a.top - b.top) < EPSILON &&
    Math.abs(a.right - b.right) < EPSILON &&
    Math.abs(a.bottom - b.bottom) < EPSILON
  );
}

function validRect(rect: LookupAnchor): boolean {
  return (
    Number.isFinite(rect.left) &&
    Number.isFinite(rect.top) &&
    Number.isFinite(rect.right) &&
    Number.isFinite(rect.bottom) &&
    (rect.right - rect.left > 0 || rect.bottom - rect.top > 0)
  );
}

export function useLiveAnchor(
  anchor: LookupAnchor,
  /**
   * Optional Shadow DOM root holding the card. Native scroll events are not
   * composed, so scrolls inside a shadow root (e.g. a definition list in a
   * nested page-overlay card) never reach the document capture listener.
   */
  scrollRoot?: EventTarget | null,
): LookupAnchor {
  const [live, setLive] = useState<LookupAnchor>(() => plain(anchor));
  const liveRef = useRef(live);
  liveRef.current = live;

  useEffect(() => {
    const initial = plain(anchor);
    liveRef.current = initial;
    setLive((previous) =>
      sameRect(previous, initial) ? previous : initial,
    );
    const getRect = anchor.getRect;
    if (typeof getRect !== 'function') {
      return;
    }
    let active = true;

    // `force` re-renders even when the rect is unchanged: a window resize
    // changes positionFor's clamping/max-height while the anchor stays put.
    const measure = (force = false) => {
      if (!active) return;
      let next: LookupAnchor | null = null;
      try {
        next = getRect();
      } catch {
        next = null;
      }
      if (next === null || !validRect(next)) return;
      const nextPlain = plain(next);
      if (!force && sameRect(liveRef.current, nextPlain)) return;
      liveRef.current = nextPlain;
      setLive(nextPlain);
    };

    measure();

    const onViewportChange = () => measure();
    const onResize = () => measure(true);
    // Document capture sees page scroll and light-DOM element scroll; the
    // optional shadow root covers non-composed scrolls inside its own tree.
    document.addEventListener('scroll', onViewportChange, true);
    scrollRoot?.addEventListener('scroll', onViewportChange, true);
    window.addEventListener('resize', onResize, true);
    window.visualViewport?.addEventListener('resize', onResize);
    window.visualViewport?.addEventListener('scroll', onViewportChange);
    window.addEventListener(ANCHOR_LAYOUT_EVENT, onViewportChange);
    return () => {
      active = false;
      document.removeEventListener('scroll', onViewportChange, true);
      scrollRoot?.removeEventListener('scroll', onViewportChange, true);
      window.removeEventListener('resize', onResize, true);
      window.visualViewport?.removeEventListener('resize', onResize);
      window.visualViewport?.removeEventListener('scroll', onViewportChange);
      window.removeEventListener(ANCHOR_LAYOUT_EVENT, onViewportChange);
    };
  }, [anchor, scrollRoot]);

  // Let nested cards re-measure after this card's new position commits
  // (a selection inside a parent card moves with the parent card).
  useLayoutEffect(() => {
    window.dispatchEvent(new Event(ANCHOR_LAYOUT_EVENT));
  }, [live]);

  return live;
}
