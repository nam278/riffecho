import type { VirtualItem } from '@tanstack/react-virtual';
import { Check, Play } from 'lucide-react';
import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
} from 'react';

import {
  renderedVirtualItems,
  useSegmentVirtualizer,
  virtualItemsKey,
} from '@/components/transcript/use-segment-virtualizer';
import { Button } from '@/components/ui/button';
import { dictationRowLabel } from '@/lib/dictation';
import { formatTime } from '@/lib/format';
import type { Segment } from '@/lib/messages';
import { riffStatus, type Progress } from '@/lib/storage';
import {
  DEFAULT_TRANSCRIPT_STYLE,
  transcriptLineCss,
  type TranscriptStyle,
} from '@/lib/transcript-style';
import { cn } from '@/lib/utils';

type SegmentListProps = {
  segments: Segment[];
  activeId: string | null;
  /** Xem: the sentence under the video clock; falls back to `activeId`. */
  playingId?: string | null;
  /** Xem: keep the playing sentence in view without jumping every poll. */
  autoScroll?: boolean;
  progress: Progress;
  onSelect: (id: string) => void;
  /** Vietnamese translations keyed by segment id. */
  translations?: ReadonlyMap<string, string>;
  /** Rows whose on-device translation is in flight. */
  pending?: ReadonlySet<string>;
  /** Reports the riff ids currently inside the scroll viewport. */
  onVisibleChange?: (ids: string[]) => void;
  /**
   * Nghe chép: only sentence number, timestamp and status may render. No
   * English text, translation, riff progress or lookup hooks reach the DOM or
   * the accessible name.
   */
  concealed?: boolean;
  /** Concealed mode: sentence ids the learner skipped with Bỏ qua. */
  skippedIds?: ReadonlySet<string>;
  /** Concealed mode: sentence ids the learner already checked. */
  checkedIds?: ReadonlySet<string>;
  /** Concealed mode: sentence ids the learner revealed with Xem đáp án. */
  revealedIds?: ReadonlySet<string>;
  /** Global transcript typography; defaults to the shipped look. */
  transcriptStyle?: TranscriptStyle;
  /**
   * Segment ids that hold an open lookup / sentence-explanation anchor. Long
   * lists keep these rows mounted even outside the viewport window so the
   * live card anchor stays attached to real text (Hard rule 13).
   */
  pinnedIds?: readonly string[];
};

const STATUS_LABEL = {
  again: 'Luyện lại',
  good: 'Đạt',
} as const;

const STATUS_CLASS = {
  again: 'border-foreground bg-secondary text-secondary-foreground',
  good: 'border-foreground bg-accent text-accent-foreground',
} as const;

/**
 * Scrollable riff list. Rows are inert text (#210): clicking the row never
 * seeks/plays — only the per-row Phát button calls `onSelect` (Xem seeks to
 * the sentence; Luyện starts its riff; Nghe chép plays the hidden queue
 * sentence once). Drag-select and double-click word lookup on the text
 * stay exactly as before.
 */
export const SegmentList = memo(function SegmentList({
  segments,
  activeId,
  playingId,
  autoScroll = false,
  progress,
  onSelect,
  translations,
  pending,
  onVisibleChange,
  concealed = false,
  skippedIds,
  checkedIds,
  revealedIds,
  transcriptStyle = DEFAULT_TRANSCRIPT_STYLE,
  pinnedIds,
}: SegmentListProps) {
  const sectionRef = useRef<HTMLElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const [scrollElement, setScrollElement] = useState<HTMLElement | null>(
    null,
  );

  useLayoutEffect(() => {
    setScrollElement(
      sectionRef.current?.closest<HTMLElement>(
        '[data-slot="scroll-area-viewport"]',
      ) ?? null,
    );
  }, []);

  const activeSegmentId = playingId ?? activeId;
  const activeIndex = useMemo(
    () => segments.findIndex((segment) => segment.id === activeSegmentId),
    [activeSegmentId, segments],
  );
  const pinnedKey = pinnedIds?.join('|') ?? '';
  const pinnedIndexes = useMemo(() => {
    const indexes = new Set<number>();
    if (activeIndex >= 0) indexes.add(activeIndex);
    if (pinnedKey !== '') {
      for (const id of pinnedKey.split('|')) {
        const index = segments.findIndex((segment) => segment.id === id);
        if (index >= 0) indexes.add(index);
      }
    }
    return [...indexes].sort((a, b) => a - b);
  }, [activeIndex, pinnedKey, segments]);

  const getItemKey = useCallback(
    (index: number) => segments[index]?.id ?? String(index),
    [segments],
  );
  const estimateSize = useCallback(
    () => (concealed ? 56 : 82),
    [concealed],
  );
  const { virtualize, virtualizer, scrollMargin } = useSegmentVirtualizer({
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
  const virtualKey = virtualItems ? virtualItemsKey(virtualItems) : '';

  // The per-row Phát button is the only seek/play activator (#210); the
  // surrounding row is inert text for selection/lookup gestures.
  const playRow = (event: MouseEvent<HTMLButtonElement>, segmentId: string) => {
    event.stopPropagation();
    if (event.detail > 1) {
      return;
    }
    onSelect(segmentId);
  };

  useEffect(() => {
    if (!autoScroll || !playingId) {
      return;
    }
    // Do not shift the list under an in-progress drag selection either.
    const selection = window.getSelection();
    if (selection !== null && !selection.isCollapsed) {
      return;
    }
    // Scroll only when the sentence changes, not on every clock poll. The
    // playing row is pinned to the middle of the viewport so the learner
    // always sees the current riff with the same amount of context above and
    // below; the smooth scroll keeps the list from jumping.
    const list = listRef.current;
    if (!list) {
      return;
    }
    const row = Array.from(
      list.querySelectorAll<HTMLElement>('[data-segment-id]'),
    ).find((node) => node.dataset.segmentId === playingId);
    if (!row) {
      return;
    }
    const viewport = list.closest<HTMLElement>(
      '[data-slot="scroll-area-viewport"]',
    );
    if (!viewport) {
      row.scrollIntoView({ block: 'center', behavior: 'smooth' });
      return;
    }
    const rowRect = row.getBoundingClientRect();
    const viewportRect = viewport.getBoundingClientRect();
    const rowCenterY = rowRect.top + rowRect.height / 2;
    const viewportCenterY = viewportRect.top + viewportRect.height / 2;
    const delta = rowCenterY - viewportCenterY;
    if (Math.abs(delta) < 2) {
      return;
    }
    viewport.scrollBy({ top: delta, behavior: 'smooth' });
  }, [autoScroll, playingId, segments]);

  const visibleRef = useRef<Set<string>>(new Set());
  const observerRef = useRef<IntersectionObserver | null>(null);
  const observedRef = useRef<Set<Element>>(new Set());
  const onVisibleRef = useRef(onVisibleChange);
  onVisibleRef.current = onVisibleChange;
  const hasVisibleHandler = onVisibleChange !== undefined;

  useEffect(() => {
    if (!hasVisibleHandler) {
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        let changed = false;
        for (const entry of entries) {
          const id = (entry.target as HTMLElement).dataset.segmentId;
          if (!id) {
            continue;
          }
          if (entry.isIntersecting) {
            if (!visibleRef.current.has(id)) {
              visibleRef.current.add(id);
              changed = true;
            }
          } else if (visibleRef.current.delete(id)) {
            changed = true;
          }
        }
        if (changed) {
          onVisibleRef.current?.([...visibleRef.current]);
        }
      },
      // Start a little below the fold so scrolling stays ahead of the queue.
      { rootMargin: '0px 0px 160px 0px' },
    );
    observerRef.current = observer;
    observedRef.current = new Set();
    return () => {
      observer.disconnect();
      observerRef.current = null;
      observedRef.current.clear();
      visibleRef.current.clear();
    };
  }, [hasVisibleHandler]);

  // Reconcile observed rows whenever the mounted window changes (scroll in
  // the virtualized list, or a segments swap): observe new rows, unobserve
  // rows that unmounted, and drop their ids from the visible set.
  useEffect(() => {
    const observer = observerRef.current;
    const list = listRef.current;
    if (!observer || !list) {
      return;
    }
    const nodes = Array.from(
      list.querySelectorAll<HTMLElement>('[data-segment-id]'),
    );
    const mounted = new Set<Element>(nodes);
    for (const node of [...observedRef.current]) {
      if (!mounted.has(node)) {
        observer.unobserve(node);
        observedRef.current.delete(node);
      }
    }
    for (const node of nodes) {
      if (!observedRef.current.has(node)) {
        observer.observe(node);
        observedRef.current.add(node);
      }
    }
    const mountedIds = new Set<string>();
    for (const node of nodes) {
      const id = node.dataset.segmentId;
      if (id) mountedIds.add(id);
    }
    let changed = false;
    for (const id of [...visibleRef.current]) {
      if (!mountedIds.has(id)) {
        visibleRef.current.delete(id);
        changed = true;
      }
    }
    if (changed) {
      onVisibleRef.current?.([...visibleRef.current]);
    }
  }, [segments, virtualKey, hasVisibleHandler]);

  const entries: Array<{
    segment: Segment;
    index: number;
    item: VirtualItem | undefined;
  }> =
    virtualize && virtualItems
      ? virtualItems.flatMap((item) => {
          const segment = segments[item.index];
          return segment ? [{ segment, index: item.index, item }] : [];
        })
      : segments.map((segment, index) => ({ segment, index, item: undefined }));

  return (
    <section
      aria-labelledby="riff-list-title"
      className="flex flex-col gap-2"
      data-lookup-scope={concealed ? undefined : ''}
      ref={sectionRef}
    >
      <div className="flex items-end justify-between px-0.5">
        <h2 className="comic-title text-2xl leading-none" id="riff-list-title">
          {concealed ? 'Hàng đợi' : 'Câu'}
        </h2>
        <p className="text-[11px] font-extrabold tracking-[0.12em] text-muted-foreground uppercase">
          {concealed
            ? `${segments.length} câu · đã ẩn chữ`
            : `${segments.length} câu · đích 4–8 giây`}
        </p>
      </div>

      <ul
        className={virtualize ? 'relative' : 'flex flex-col gap-1.5'}
        ref={listRef}
        style={
          virtualize ? { height: virtualizer.getTotalSize() } : undefined
        }
      >
        {entries.map(({ segment, index, item }) => {
          const active = segment.id === (playingId ?? activeId);
          const status = concealed ? null : riffStatus(progress, segment.id);
          const attempts = concealed
            ? 0
            : (progress.riffState[segment.id]?.attempts ?? 0);
          const translation = concealed
            ? null
            : (translations?.get(segment.id) ?? null);
          const translating = concealed
            ? false
            : (pending?.has(segment.id) ?? false);
          const skipped = concealed && (skippedIds?.has(segment.id) ?? false);
          const checked = concealed && (checkedIds?.has(segment.id) ?? false);
          const revealed =
            concealed && (revealedIds?.has(segment.id) ?? false);

          return (
            <li
              aria-current={active ? 'true' : undefined}
              aria-label={
                concealed
                  ? dictationRowLabel(
                      index,
                      segment,
                      skipped,
                      checked,
                      revealed,
                    )
                  : `Câu ${index + 1}, ${formatTime(segment.startMs / 1000)} đến ${formatTime(
                      segment.endMs / 1000,
                    )}: ${segment.text}${translation ? ` — ${translation}` : ''}`
              }
              aria-posinset={item ? index + 1 : undefined}
              aria-setsize={item ? segments.length : undefined}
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
                className={cn(
                  'group flex w-full items-start gap-2.5 rounded-lg border-2 px-2.5 py-2 text-left transition-all select-text',
                  active
                    ? 'comic-shadow-sm border-foreground bg-secondary/70 dark:bg-secondary/20'
                    : 'border-transparent',
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    'mt-0.5 grid size-6 shrink-0 place-items-center rounded-full border-2 border-foreground text-[11px] font-black select-none',
                    active
                      ? 'bg-primary text-primary-foreground'
                      : checked
                        ? 'bg-accent'
                        : skipped
                          ? 'bg-secondary'
                          : status === 'good'
                            ? 'bg-accent'
                            : status === 'again'
                              ? 'bg-secondary'
                              : 'bg-card',
                  )}
                >
                  {status === 'good' && !active ? (
                    <Check className="size-3.5" strokeWidth={3} />
                  ) : (
                    index + 1
                  )}
                </span>

                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-1.5 text-[11px] font-extrabold tracking-[0.1em] uppercase select-none">
                    <span
                      className={cn(
                        'font-mono tabular-nums',
                        active &&
                          'text-secondary-foreground dark:text-foreground',
                      )}
                    >
                      {formatTime(segment.startMs / 1000)}–{formatTime(segment.endMs / 1000)}
                    </span>
                    {concealed
                      ? checked
                        ? (
                            <span className="rounded-sm border border-foreground bg-accent px-1 text-[11px] tracking-normal text-accent-foreground">
                              Đã kiểm tra
                            </span>
                          )
                        : revealed
                          ? (
                              <span className="rounded-sm border border-foreground bg-secondary px-1 text-[11px] tracking-normal text-secondary-foreground">
                                Đã xem
                              </span>
                            )
                          : skipped
                            ? (
                                <span className="rounded-sm border border-foreground bg-secondary px-1 text-[11px] tracking-normal text-secondary-foreground">
                                  Bỏ qua
                                </span>
                              )
                            : null
                      : status !== null && status !== 'new'
                        ? (
                            <span
                              className={cn(
                                'rounded-sm border px-1 text-[11px] tracking-normal',
                                STATUS_CLASS[status],
                              )}
                            >
                              {STATUS_LABEL[status]}
                            </span>
                          )
                        : null}
                    {/* "Mới" is the default for every untouched riff; showing
                        it on each row is noise. The number circle already
                        carries that state, so only surface a tag once the
                        learner has rated the riff. */}
                    {attempts > 0 ? (
                      <span
                        className={
                          active
                            ? 'text-secondary-foreground dark:text-foreground'
                            : 'text-muted-foreground'
                        }
                      >
                        {attempts} lần
                      </span>
                    ) : null}
                    {active ? (
                      <span className="ml-auto rounded-sm border border-foreground bg-primary px-1 text-primary-foreground">
                        Hiện tại
                      </span>
                    ) : null}
                  </span>

                  {concealed ? null : (
                    <>
                      <span
                        className={cn(
                          'mt-1 block text-sm leading-snug font-bold select-text',
                          // Same foreground ink on active and inactive rows;
                          // the active row's tint and border carry the state.
                          // Custom transcript font/size rides on the same
                          // shared style for every row.
                          'text-foreground',
                        )}
                        data-lookup-text=""
                        style={transcriptLineCss(transcriptStyle.en, 14)}
                      >
                        {segment.text}
                      </span>
                      {translation ? (
                        <span
                          className={cn(
                            // Light italic, like the subtitle's VI line: weight
                            // and slant separate it from the English line on every
                            // row, the current one included. One bright-enough
                            // ink in both active and inactive rows; dark mode
                            // lifts it to 85% foreground so it stays readable
                            // on the active tint and card.
                            'mt-0.5 block text-[13px] leading-snug font-medium italic select-none',
                            'text-foreground/75 dark:text-foreground/85',
                          )}
                          lang="vi"
                          style={transcriptLineCss(transcriptStyle.vi, 13)}
                        >
                          {translation}
                        </span>
                      ) : translating ? (
                        <span
                          className={cn(
                            'mt-0.5 block text-[11px] font-bold italic select-none',
                            'text-foreground/75 dark:text-foreground/85',
                          )}
                          lang="vi"
                          style={transcriptLineCss(transcriptStyle.vi, 11)}
                        >
                          Đang dịch…
                        </span>
                      ) : null}
                    </>
                  )}
                </span>

                <Button
                  aria-label={`Phát câu ${index + 1}`}
                  className="mt-0.5 size-7 shrink-0 rounded-full border-2 border-foreground bg-card p-0 text-foreground select-none"
                  onClick={(event) => playRow(event, segment.id)}
                  size="icon-sm"
                  title="Phát câu này"
                  type="button"
                  variant="ghost"
                >
                  <Play aria-hidden="true" className="size-3 fill-current" />
                </Button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
});
