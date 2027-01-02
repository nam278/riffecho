/**
 * Xem transcript list, extracted from `Player.tsx` so the long-list virtual
 * window (issue #276) lives beside the Luyện/Nghe chép list. Short lists keep
 * the exact pre-virtual DOM (`content-visibility` rows, `<ol>` as the scroll
 * container); above 80 rows the rows are windowed and the active row stays
 * pinned so auto-scroll/`scrollIntoView` still finds it. The auto-scroll
 * cadence (enter, neighbour glide, 8 s hand pause, settle after translations)
 * stays in `useXemScroll`.
 */
import {
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

import {
  renderedVirtualItems,
  shouldVirtualizeRows,
  useSegmentVirtualizer,
} from '@riff/components/transcript/use-segment-virtualizer';
import { formatTimeMs } from '@riff/lib/format';
import type { Segment } from '@riff/lib/messages';
import {
  transcriptLineCss,
  type TranscriptStyle,
} from '@riff/lib/transcript-style';
import { RowPlayButton, SKIP_OFFSCREEN_ROW, transcriptRowClass } from '@/screens/SentenceList';
import { TranslationLine } from '@/screens/TranslationLine';
import type { PlayerState } from '@/state/use-player';
import { useXemScroll } from '@/state/use-xem-scroll';

const XEM_SCROLL_CLASS =
  'min-h-0 flex-1 scroll-pb-[var(--tab-bar-clearance)] space-y-1.5 overflow-y-auto px-4 pt-1 pb-[calc(0.25rem+var(--tab-bar-clearance))]';

const XEM_VIRTUAL_SCROLL_CLASS =
  'min-h-0 flex-1 scroll-pb-[var(--tab-bar-clearance)] overflow-y-auto px-4 pt-1 pb-[calc(0.25rem+var(--tab-bar-clearance))]';

type XemTranscriptProps = {
  segments: readonly Segment[];
  activeIndex: number;
  translations: ReadonlyMap<string, string>;
  transcriptStyle: TranscriptStyle;
  playDisabled: boolean;
  onPlay: (index: number) => void;
  watching: boolean;
  playerStatus: PlayerState['status'];
  autoScroll: boolean;
  playing: boolean;
  videoSeen: boolean;
  activeViText: string | null;
};

export function XemTranscript({
  segments,
  activeIndex,
  translations,
  transcriptStyle,
  playDisabled,
  onPlay,
  watching,
  playerStatus,
  autoScroll,
  playing,
  videoSeen,
  activeViText,
}: XemTranscriptProps) {
  const rowRefs = useRef<Array<HTMLElement | null>>([]);
  const scrollRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLOListElement>(null);
  const [scrollElement, setScrollElement] = useState<HTMLElement | null>(
    null,
  );

  const virtualize = shouldVirtualizeRows(segments.length);

  useLayoutEffect(() => {
    setScrollElement(virtualize ? scrollRef.current : null);
  }, [virtualize]);

  const pinnedIndexes = useMemo(
    () =>
      activeIndex >= 0 && activeIndex < segments.length ? [activeIndex] : [],
    [activeIndex, segments.length],
  );
  const getItemKey = useCallback(
    (index: number) => segments[index]?.id ?? String(index),
    [segments],
  );
  const estimateSize = useCallback(() => 92, []);
  const { virtualizer, scrollMargin } = useSegmentVirtualizer({
    count: segments.length,
    enabled: true,
    scrollElement,
    listRef,
    getItemKey,
    estimateSize,
    pinnedIndexes,
    gap: 6,
  });
  const virtualItems = virtualize
    ? renderedVirtualItems(virtualizer, pinnedIndexes)
    : null;

  const xemScroll = useXemScroll({
    watching,
    playerStatus,
    autoScroll,
    playing,
    videoSeen,
    activeIndex,
    activeViText,
    rowRefs,
  });

  type RowItem = ReturnType<typeof renderedVirtualItems>[number];
  const rows: Array<{ segment: Segment; index: number; item?: RowItem }> =
    virtualItems !== null
      ? virtualItems.flatMap((item) => {
          const segment = segments[item.index];
          return segment ? [{ segment, index: item.index, item }] : [];
        })
      : segments.map((segment, index) => ({ segment, index }));

  const renderRow = (
    segment: Segment,
    index: number,
    item?: RowItem,
  ): ReactNode => {
    const active = index === activeIndex;
    const rowVi = translations.get(segment.id) ?? null;
    return (
      <li
        aria-current={active ? 'true' : undefined}
        aria-posinset={item ? index + 1 : undefined}
        aria-setsize={item ? segments.length : undefined}
        className={
          item
            ? undefined
            : active
              ? undefined
              : SKIP_OFFSCREEN_ROW
        }
        data-index={item ? item.index : undefined}
        data-segment-id={segment.id}
        key={segment.id}
        ref={item ? virtualizer.measureElement : undefined}
        style={
          item
            ? {
                position: 'absolute',
                top: 0,
                left: 0,
                width: '100%',
                transform: `translateY(${item.start - scrollMargin}px)`,
              }
            : undefined
        }
      >
        <div
          className={`flex w-full min-h-[44px] items-center gap-3 ${transcriptRowClass(active)}`}
          ref={(node) => {
            rowRefs.current[index] = node;
          }}
        >
          <span className="flex shrink-0 flex-col items-center gap-2">
            <span
              className={`font-mono text-xs font-extrabold tabular-nums ${
                active
                  ? 'text-secondary-foreground dark:text-foreground'
                  : ''
              }`}
            >
              {formatTimeMs(segment.startMs)}
            </span>
            <RowPlayButton
              disabled={playDisabled}
              index={index}
              onPlay={() => onPlay(index)}
            />
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span
              // The same foreground ink on active and inactive rows;
              // the active tint and border carry the state.
              className="leading-snug font-bold text-foreground"
              data-lookup-text=""
              style={transcriptLineCss(transcriptStyle.en, 16)}
            >
              {segment.text}
            </span>
            <TranslationLine
              basePx={14}
              className="text-sm"
              transcriptStyle={transcriptStyle.vi}
              translation={rowVi}
            />
          </span>
        </div>
      </li>
    );
  };

  if (!virtualize) {
    return (
      <ol
        aria-label="Transcript"
        className={XEM_SCROLL_CLASS}
        data-lookup-scope=""
        data-xem-scroll=""
        {...xemScroll}
      >
        {rows.map(({ segment, index }) => renderRow(segment, index))}
        {segments.length === 0 ? (
          <li className="py-3 text-sm text-muted-foreground">
            Đang tải phụ đề…
          </li>
        ) : null}
      </ol>
    );
  }

  return (
    <div
      className={XEM_VIRTUAL_SCROLL_CLASS}
      data-lookup-scope=""
      data-xem-scroll=""
      ref={scrollRef}
      {...xemScroll}
    >
      <ol
        aria-label="Transcript"
        className="relative"
        onScroll={xemScroll.onScroll}
        ref={listRef}
        style={{ height: virtualizer.getTotalSize() }}
      >
        {rows.map(({ segment, index, item }) =>
          renderRow(segment, index, item),
        )}
      </ol>
    </div>
  );
}
