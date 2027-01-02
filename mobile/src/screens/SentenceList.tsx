/**
 * Sentence list for Luyện + Nghe chép — mobile adaptation of the
 * extension's `SegmentList` (`features/transcript/components`), same
 * heading, number circle, time range and status chips. Plain rows
 * (Luyện) show the sentence text plus the practiced status from the
 * shared Progress (`Đạt` / `Luyện lại` + attempts); concealed rows
 * (Nghe chép) never render English text — only the number, time range
 * and `Đã kiểm tra` / `Đã xem` / `Bỏ qua` chips like the extension
 * queue, all on one line with the Phát button. Rows are inert text (#210, owner-directed): tapping
 * row text never seeks/plays (on mobile it is the tap-word lookup
 * surface instead); only the per-row Phát button — like the extension's
 * — activates the row (select + one pass). The current row scrolls into
 * view when the cursor changes (the list is the scroll region below the
 * pinned card on mobile).
 */
import {
  memo,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import { Check, Play } from 'lucide-react';

import {
  renderedVirtualItems,
  useSegmentVirtualizer,
} from '@riff/components/transcript/use-segment-virtualizer';
import { dictationRowLabel } from '@riff/lib/dictation';
import { formatTime } from '@riff/lib/format';
import type { Segment } from '@riff/lib/messages';
import { riffStatus, type Progress } from '@riff/lib/storage';
import {
  DEFAULT_TRANSCRIPT_STYLE,
  transcriptLineCss,
  type TranscriptStyle,
} from '@riff/lib/transcript-style';
import { TranslationLine } from '@/screens/TranslationLine';

const STATUS_LABEL = {
  again: 'Luyện lại',
  good: 'Đạt',
} as const;

/**
 * Inset rounded transcript row, shared by the Luyện/Nghe chép list and the
 * Xem rows: the active one is filled and ruled, the others reserve the same
 * border so nothing shifts.
 */
export function transcriptRowClass(active: boolean): string {
  return `rounded-lg border-2 px-2.5 py-2 text-left ${
    active
      ? 'comic-shadow-sm border-foreground bg-secondary/70 dark:bg-secondary/20'
      : 'border-transparent'
  }`;
}

/**
 * Rows out of view skip layout and paint (spec §10); the intrinsic size keeps
 * the scrollbar steady until a row has been measured once. Never on the
 * current row: the containment would clip its shadow.
 */
export const SKIP_OFFSCREEN_ROW =
  '[content-visibility:auto] [contain-intrinsic-size:auto_5.25rem]';

/** The same for a Nghe chép queue row, which is one line tall. */
const SKIP_OFFSCREEN_QUEUE_ROW =
  '[content-visibility:auto] [contain-intrinsic-size:auto_3.75rem]';

const STATUS_CLASS = {
  again: 'border-foreground bg-secondary text-secondary-foreground',
  good: 'border-foreground bg-accent text-accent-foreground',
} as const;

/**
 * Per-row Phát button (#210): 44pt touch target with a smaller visual
 * circle (owner 2026-12-13, under the row timestamp for a tidier row). No
 * `.btn-press`: its frame would box the circle in every skin, so focus is a
 * ring and the press fills the circle.
 * Shared by the Luyện/Nghe chép list and the Xem transcript rows so the
 * one seek/play activator cannot drift between surfaces.
 */
export function RowPlayButton({
  index,
  onPlay,
  disabled = false,
}: {
  index: number;
  onPlay: () => void;
  /** The player is not there yet. */
  disabled?: boolean;
}) {
  return (
    <button
      aria-label={`Phát câu ${index + 1}`}
      className="group grid size-11 shrink-0 place-items-center rounded-full text-foreground outline-none focus-visible:outline-3 focus-visible:-outline-offset-2 focus-visible:outline-ring disabled:opacity-50"
      disabled={disabled}
      onClick={onPlay}
      title="Phát câu này"
      type="button"
    >
      <span className="grid size-8 place-items-center rounded-full border-2 border-foreground bg-card group-active:bg-muted">
        <Play aria-hidden="true" className="size-3.5 fill-current" />
      </span>
    </button>
  );
}

type SentenceListProps = {
  segments: readonly Segment[];
  currentIndex: number;
  /** Nghe chép queue: hide sentence text, show dictation status chips. */
  concealed?: boolean;
  checkedIds?: ReadonlySet<string>;
  revealedIds?: ReadonlySet<string>;
  skippedIds?: ReadonlySet<string>;
  /** Luyện rows: practiced status + attempts from shared progress. */
  progress?: Progress | null;
  /** Vietnamese translations keyed by segment id (never concealed). */
  translations?: ReadonlyMap<string, string>;
  /** Rows whose translation is in flight (never concealed). */
  pending?: ReadonlySet<string>;
  /** Per-row Phát button: select that sentence and play it once (#210). */
  onPlay: (index: number) => void;
  /** The player is still loading: rows are readable, Phát waits. */
  playDisabled?: boolean;
  /** Global transcript typography; defaults to the shipped look. */
  transcriptStyle?: TranscriptStyle;
};

/** Memoized: typing and recording must not re-render a few hundred rows. */
export const SentenceList = memo(function SentenceList({
  segments,
  currentIndex,
  concealed = false,
  checkedIds,
  revealedIds,
  skippedIds,
  progress = null,
  translations,
  pending,
  onPlay,
  playDisabled = false,
  transcriptStyle = DEFAULT_TRANSCRIPT_STYLE,
}: SentenceListProps) {
  const titleId = useId();
  const rowRefs = useRef<Array<HTMLDivElement | null>>([]);
  const sectionRef = useRef<HTMLElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const [scrollElement, setScrollElement] = useState<HTMLElement | null>(
    null,
  );

  useLayoutEffect(() => {
    setScrollElement(
      sectionRef.current?.closest<HTMLElement>('[data-sentence-scroll]') ??
        null,
    );
  }, []);

  const pinnedIndexes = useMemo(
    () => (currentIndex >= 0 && currentIndex < segments.length ? [currentIndex] : []),
    [currentIndex, segments.length],
  );
  const getItemKey = useCallback(
    (index: number) => segments[index]?.id ?? String(index),
    [segments],
  );
  const estimateSize = useCallback(
    () => (concealed ? 60 : 104),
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

  useEffect(() => {
    if (currentIndex < 0) return;
    rowRefs.current[currentIndex]?.scrollIntoView({ block: 'nearest' });
  }, [currentIndex, scrollElement]);

  type RowItem = ReturnType<typeof renderedVirtualItems>[number];
  const rows: Array<{ segment: Segment; index: number; item?: RowItem }> =
    virtualItems !== null
      ? virtualItems.flatMap((item) => {
          const segment = segments[item.index];
          return segment ? [{ segment, index: item.index, item }] : [];
        })
      : segments.map((segment, index) => ({ segment, index }));

  return (
    <section
      aria-labelledby={titleId}
      className="flex flex-col gap-2"
      ref={sectionRef}
    >
      <div className="flex items-end justify-between px-0.5">
        <h2 className="comic-title text-2xl leading-none" id={titleId}>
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
        {rows.map(({ segment, index, item }) => {
          const active = index === currentIndex;
          const status =
            concealed || progress === null
              ? 'new'
              : riffStatus(progress, segment.id);
          const attempts = concealed
            ? 0
            : (progress?.riffState[segment.id]?.attempts ?? 0);
          const skipped = concealed && (skippedIds?.has(segment.id) ?? false);
          const checked = concealed && (checkedIds?.has(segment.id) ?? false);
          const revealed =
            concealed && (revealedIds?.has(segment.id) ?? false);
          const translation = concealed
            ? null
            : (translations?.get(segment.id) ?? null);
          const translating = concealed
            ? false
            : (pending?.has(segment.id) ?? false);

          const circleClass = active
            ? 'bg-primary text-primary-foreground'
            : checked || status === 'good'
              ? 'bg-accent'
              : skipped || status === 'again'
                ? 'bg-secondary'
                : 'bg-card';

          const numberCircle = (
            <span
              aria-hidden="true"
              className={`grid size-6 shrink-0 place-items-center rounded-full border-2 border-foreground text-[11px] font-black select-none ${concealed ? '' : 'mt-0.5 '}${circleClass}`}
            >
              {status === 'good' && !active ? (
                <Check className="size-3.5" strokeWidth={3} />
              ) : (
                index + 1
              )}
            </span>
          );
          const meta = (
            <span
              className={`flex items-center text-[11px] font-extrabold uppercase select-none ${
                concealed
                  ? 'min-w-0 flex-1 gap-1 overflow-hidden tracking-normal! whitespace-nowrap'
                  : 'flex-wrap gap-1.5 tracking-[0.1em]'
              }`}
            >
              <span
                className={`font-mono tabular-nums${
                  concealed ? ' min-w-0 truncate' : ''
                }${active ? ' text-secondary-foreground dark:text-foreground' : ''}`}
              >
                {formatTime(segment.startMs / 1000)}–
                {formatTime(segment.endMs / 1000)}
              </span>
              {concealed ? (
                checked ? (
                  <span className="shrink-0 rounded-sm border border-foreground bg-accent px-1 text-[11px] tracking-normal">
                    Đã kiểm tra
                  </span>
                ) : revealed ? (
                  <span className="shrink-0 rounded-sm border border-foreground bg-secondary px-1 text-[11px] tracking-normal">
                    Đã xem
                  </span>
                ) : skipped ? (
                  <span className="shrink-0 rounded-sm border border-foreground bg-secondary px-1 text-[11px] tracking-normal">
                    Bỏ qua
                  </span>
                ) : null
              ) : status !== 'new' ? (
                <span
                  className={`rounded-sm border px-1 text-[11px] tracking-normal ${STATUS_CLASS[status]}`}
                >
                  {STATUS_LABEL[status]}
                </span>
              ) : null}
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
                <span className="ml-auto shrink-0 rounded-sm border border-foreground bg-primary px-1 text-primary-foreground">
                  Hiện tại
                </span>
              ) : null}
            </span>
          );
          const play = (
            <RowPlayButton
              disabled={playDisabled}
              index={index}
              onPlay={() => onPlay(index)}
            />
          );

          return (
            <li
              aria-current={active ? 'true' : undefined}
              aria-label={
                concealed
                  ? dictationRowLabel(index, segment, skipped, checked, revealed)
                  : `Câu ${index + 1}, ${formatTime(segment.startMs / 1000)} đến ${formatTime(segment.endMs / 1000)}: ${segment.text}${translation ? ` — ${translation}` : ''}`
              }
              aria-posinset={item ? index + 1 : undefined}
              aria-setsize={item ? segments.length : undefined}
              className={
                virtualize
                  ? undefined
                  : active
                    ? undefined
                    : concealed
                      ? SKIP_OFFSCREEN_QUEUE_ROW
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
                className={`flex min-h-11 w-full ${concealed ? 'items-center gap-2 py-1.5!' : 'items-start gap-2.5'} ${transcriptRowClass(active)}`}
                ref={(node) => {
                  rowRefs.current[index] = node;
                }}
              >
                {numberCircle}
                {concealed ? (
                  <>
                    {meta}
                    {play}
                  </>
                ) : (
                  <span className="min-w-0 flex-1">
                    {meta}
                    <span className="mt-1 flex items-start gap-2">
                      {play}
                      <span className="min-w-0 flex-1">
                        <span
                          className="block pt-2.5 text-sm leading-snug font-bold text-foreground"
                          data-lookup-text=""
                          style={transcriptLineCss(transcriptStyle.en, 14)}
                        >
                          {segment.text}
                        </span>
                        <TranslationLine
                          basePx={13}
                          className="text-[13px]"
                          transcriptStyle={transcriptStyle.vi}
                          translating={translating}
                          translation={translation}
                        />
                      </span>
                    </span>
                  </span>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
});
