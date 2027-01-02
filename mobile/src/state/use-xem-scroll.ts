import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type MutableRefObject,
} from 'react';

import type { PlayerState } from '@/state/use-player';
import { AUTO_SCROLL_PAUSE_MS, shouldAutoScroll } from '@/state/watch';

/** Time for the rows to take their real height before the second look. */
const SCROLL_SETTLE_MS = 500;
/** Scroll events this soon after the learner's hand are still the learner's. */
const SCROLL_CHAIN_MS = 300;

/**
 * Keeps the Xem list on the sentence being said, out of the way of the
 * learner's hand. Returns the handlers for the scrolling list.
 */
export function useXemScroll({
  watching,
  playerStatus,
  autoScroll,
  playing,
  videoSeen,
  activeIndex,
  activeViText,
  rowRefs,
}: {
  watching: boolean;
  playerStatus: PlayerState['status'];
  autoScroll: boolean;
  playing: boolean;
  /** The video has played since the list was opened. */
  videoSeen: boolean;
  activeIndex: number;
  /** A translation arriving changes the row's height. */
  activeViText: string | null;
  rowRefs: MutableRefObject<Array<HTMLElement | null>>;
}) {
  const [scrollNonce, setScrollNonce] = useState(0);
  // The learner's hand on the Xem list. Auto-scroll waits after the last
  // movement; refs, so a scroll renders nothing until the wait is over.
  const pausedUntilRef = useRef(0);
  const lastHandMsRef = useRef(-Infinity);
  const scrollResumeRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // The row shown on entering Xem, paused or not; -1 once the learner has
  // touched the list or the video, once seen, has moved on.
  const entryRowRef = useRef<number | null>(null);
  // The row the list was last taken to; null once the learner moved it.
  const scrolledRowRef = useRef<number | null>(null);
  const clearScrollPause = useCallback(() => {
    if (scrollResumeRef.current !== null) clearTimeout(scrollResumeRef.current);
    scrollResumeRef.current = null;
    pausedUntilRef.current = 0;
    lastHandMsRef.current = -Infinity;
  }, []);
  const holdAutoScroll = () => {
    const now = Date.now();
    clearScrollPause();
    lastHandMsRef.current = now;
    pausedUntilRef.current = now + AUTO_SCROLL_PAUSE_MS;
    entryRowRef.current = -1;
    scrolledRowRef.current = null;
    // Look again when the wait is over, not just on the next sentence.
    scrollResumeRef.current = setTimeout(
      () => setScrollNonce((n) => n + 1),
      AUTO_SCROLL_PAUSE_MS,
    );
  };
  // A drag or its momentum keeps the wait going; a scroll with no hand just
  // before it (rows changing size) does not.
  const handleListScroll = () => {
    if (Date.now() - lastHandMsRef.current <= SCROLL_CHAIN_MS) holdAutoScroll();
  };
  const handMoved = () => {
    lastHandMsRef.current = Date.now();
  };
  useEffect(() => clearScrollPause, [clearScrollPause]);

  useEffect(() => {
    if (!watching) {
      // The next visit is a new list at where the video is then.
      entryRowRef.current = null;
      scrolledRowRef.current = null;
      clearScrollPause();
    }
    if (!watching || playerStatus !== 'ready' || activeIndex < 0) return;
    const entryRow = entryRowRef.current;
    const entering =
      entryRow === null ||
      entryRow === activeIndex ||
      (!videoSeen && entryRow !== -1);
    if (
      !shouldAutoScroll({
        enabled: autoScroll,
        playing: playing || entering,
        nowMs: Date.now(),
        pausedUntilMs: pausedUntilRef.current,
      })
    ) {
      return;
    }
    const row = rowRefs.current[activeIndex];
    if (!row) return;
    entryRowRef.current = entering ? activeIndex : -1;
    // Only the step to a neighbouring sentence glides. Farther off, rows not
    // yet seen have estimated heights, and a smooth scroll would aim wrong.
    const scrolledRow = scrolledRowRef.current;
    const behavior: ScrollBehavior =
      entering ||
      scrolledRow === null ||
      Math.abs(activeIndex - scrolledRow) > 1 ||
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
        ? 'auto'
        : 'smooth';
    scrolledRowRef.current = activeIndex;
    row.scrollIntoView({ block: 'center', behavior });
    // Translations arrive late: once laid out, bring the whole row into view
    // if it is not.
    const settle = setTimeout(() => {
      if (Date.now() < pausedUntilRef.current) return;
      row.scrollIntoView({ block: 'nearest', behavior });
    }, SCROLL_SETTLE_MS);
    return () => clearTimeout(settle);
  }, [
    activeIndex,
    activeViText,
    autoScroll,
    clearScrollPause,
    playerStatus,
    playing,
    rowRefs,
    scrollNonce,
    videoSeen,
    watching,
  ]);

  return {
    onPointerDown: holdAutoScroll,
    onScroll: handleListScroll,
    onTouchMove: handMoved,
  };
}
