/**
 * Windowed transcript rows for long lists on both apps (extension panel and
 * mobile), backed by `@tanstack/react-virtual`. Lists at or below
 * `VIRTUALIZE_MIN_SEGMENTS` keep the plain full-DOM rendering; longer lists only
 * mount the rows around the viewport plus any pinned rows (the active row and
 * rows holding an open lookup/explanation anchor, so a cloned selection Range
 * stays attached to live text — Hard rule 13).
 */
import {
  useCallback,
  useLayoutEffect,
  useState,
  type CSSProperties,
  type RefObject,
} from 'react';
import {
  defaultRangeExtractor,
  useVirtualizer,
  type Range,
  type VirtualItem,
} from '@tanstack/react-virtual';

/** Lists longer than this render through the virtualizer. */
export const VIRTUALIZE_MIN_SEGMENTS = 80;

export function shouldVirtualizeRows(count: number): boolean {
  return count > VIRTUALIZE_MIN_SEGMENTS;
}

const NO_PINNED: readonly number[] = [];

function mergePinnedRange(
  range: Range,
  pinned: readonly number[],
  count: number,
): number[] {
  const base = defaultRangeExtractor(range);
  if (pinned.length === 0) return base;
  const indexes = new Set(base);
  for (const index of pinned) {
    if (index >= 0 && index < count) indexes.add(index);
  }
  return [...indexes].sort((a, b) => a - b);
}

const OVERSCAN = 4;
/** Matches the `gap-1.5` / `space-y-1.5` (6px) row spacing of the plain lists. */
const ROW_GAP = 6;

type UseSegmentVirtualizerOptions = {
  count: number;
  /** The scroll container; null until the component has mounted and found it. */
  scrollElement: HTMLElement | null;
  /** The list element, used to measure its offset from the scroll content. */
  listRef: RefObject<HTMLElement | null>;
  getItemKey: (index: number) => string;
  estimateSize: (index: number) => number;
  /**
   * Indexes that must stay mounted even outside the viewport window: the
   * active row and rows carrying a live lookup/explanation selection. Must be
   * memoized so the range extractor is stable between renders.
   */
  pinnedIndexes?: readonly number[];
};

export function useSegmentVirtualizer({
  count,
  scrollElement,
  listRef,
  getItemKey,
  estimateSize,
  pinnedIndexes = NO_PINNED,
}: UseSegmentVirtualizerOptions) {
  const virtualize = shouldVirtualizeRows(count);
  const [scrollMargin, setScrollMargin] = useState(0);

  // The list usually sits below a heading inside the scroll content; the
  // virtualizer needs that offset to compute which rows are in view.
  useLayoutEffect(() => {
    if (!virtualize || scrollElement === null) return;
    const list = listRef.current;
    if (!list) return;
    const measure = () => {
      const next = Math.max(
        0,
        Math.round(
          list.getBoundingClientRect().top -
            scrollElement.getBoundingClientRect().top +
            scrollElement.scrollTop,
        ),
      );
      setScrollMargin((previous) => (previous === next ? previous : next));
    };
    measure();
    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(measure);
      observer.observe(list);
      observer.observe(scrollElement);
    }
    window.addEventListener('resize', measure);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [virtualize, scrollElement, listRef]);

  const rangeExtractor = useCallback(
    (range: Range) => mergePinnedRange(range, pinnedIndexes, count),
    [pinnedIndexes, count],
  );

  const virtualizer = useVirtualizer({
    count: virtualize ? count : 0,
    enabled: virtualize,
    getScrollElement: () => scrollElement,
    getItemKey,
    estimateSize,
    overscan: OVERSCAN,
    gap: ROW_GAP,
    scrollMargin,
    rangeExtractor,
  });

  return {
    virtualize,
    virtualizer,
    scrollMargin,
  };
}

/** Items to render: the virtualizer's window plus pinned rows, in index order. */
export function renderedVirtualItems(
  virtualizer: {
    getVirtualItems: () => VirtualItem[];
    measurementsCache: VirtualItem[];
  },
  pinnedIndexes: readonly number[] = [],
): VirtualItem[] {
  const items = virtualizer.getVirtualItems();
  if (pinnedIndexes.length === 0) return items;
  const seen = new Set(items.map((item) => item.index));
  const extra: VirtualItem[] = [];
  for (const index of pinnedIndexes) {
    if (seen.has(index)) continue;
    const item = virtualizer.measurementsCache[index];
    if (item) {
      seen.add(index);
      extra.push(item);
    }
  }
  if (extra.length === 0) return items;
  return [...items, ...extra].sort((a, b) => a.index - b.index);
}

export type VirtualRowEntry<T> = {
  segment: T;
  index: number;
  /** Present only while the row is in the virtual window (or pinned). */
  item?: VirtualItem;
};

/** Maps the played window (or the whole list when short) back to segments. */
export function virtualRowEntries<T>(
  segments: readonly T[],
  virtualItems: readonly VirtualItem[] | null,
): Array<VirtualRowEntry<T>> {
  if (virtualItems === null) {
    return segments.map((segment, index) => ({ segment, index }));
  }
  return virtualItems.flatMap<VirtualRowEntry<T>>((item) => {
    const segment = segments[item.index];
    return segment ? [{ segment, index: item.index, item }] : [];
  });
}

/** Absolute placement for a windowed row inside the measured list. */
export function virtualRowStyle(
  item: VirtualItem,
  scrollMargin: number,
): CSSProperties {
  return {
    position: 'absolute',
    top: 0,
    left: 0,
    width: '100%',
    transform: `translateY(${item.start - scrollMargin}px)`,
  };
}

/** Stable dependency key for effects that react to the rendered row window. */
export function virtualItemsKey(items: readonly VirtualItem[]): string {
  return items.map((item) => item.index).join(',');
}
