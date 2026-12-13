/**
 * Sentence list for Luyện + Nghe chép — mobile adaptation of the
 * extension's `SegmentList` (`features/transcript/components`), same
 * heading, number circle, time range and status chips. Plain rows
 * (Luyện) show the sentence text plus the practiced status from the
 * shared Progress (`Đạt` / `Luyện lại` + attempts); concealed rows
 * (Nghe chép) never render English text — only the number, time range
 * and `Đã kiểm tra` / `Đã xem` / `Bỏ qua` chips, exactly like the
 * extension queue. Tapping a row only moves the cursor; playback stays
 * behind the card's explicit buttons (spec §8.2), so rows are plain
 * buttons without the extension's per-row Play affordance. The current
 * row scrolls into view when the cursor changes (the list is the scroll
 * region below the pinned card on mobile).
 */
import { useEffect, useId, useRef } from 'react';

import { Check } from 'lucide-react';

import { dictationRowLabel } from '@riff/lib/dictation';
import { formatTime } from '@riff/lib/format';
import type { Segment } from '@riff/lib/messages';
import { riffStatus, type Progress } from '@riff/lib/storage';

const STATUS_LABEL = {
  again: 'Luyện lại',
  good: 'Đạt',
} as const;

const STATUS_CLASS = {
  again: 'border-foreground bg-secondary text-secondary-foreground',
  good: 'border-foreground bg-accent text-accent-foreground',
} as const;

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
  onSelect: (index: number) => void;
};

export function SentenceList({
  segments,
  currentIndex,
  concealed = false,
  checkedIds,
  revealedIds,
  skippedIds,
  progress = null,
  onSelect,
}: SentenceListProps) {
  const titleId = useId();
  const rowRefs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    if (currentIndex < 0) return;
    rowRefs.current[currentIndex]?.scrollIntoView({ block: 'nearest' });
  }, [currentIndex]);

  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-2">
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

      <ul className="flex flex-col gap-1.5">
        {segments.map((segment, index) => {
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

          const circleClass = active
            ? 'bg-primary text-primary-foreground'
            : checked || status === 'good'
              ? 'bg-accent'
              : skipped || status === 'again'
                ? 'bg-secondary'
                : 'bg-card';

          return (
            <li key={segment.id}>
              <button
                aria-current={active ? 'true' : undefined}
                aria-label={
                  concealed
                    ? dictationRowLabel(index, segment, skipped, checked, revealed)
                    : `Câu ${index + 1}, ${formatTime(segment.startMs / 1000)} đến ${formatTime(segment.endMs / 1000)}: ${segment.text}`
                }
                className={`flex min-h-11 w-full items-start gap-2.5 rounded-lg border-2 px-2.5 py-2 text-left ${
                  active
                    ? 'comic-shadow-sm border-foreground bg-secondary/70'
                    : 'border-transparent'
                }`}
                onClick={() => onSelect(index)}
                ref={(node) => {
                  rowRefs.current[index] = node;
                }}
                type="button"
              >
                <span
                  aria-hidden="true"
                  className={`mt-0.5 grid size-6 shrink-0 place-items-center rounded-full border-2 border-foreground text-[11px] font-black select-none ${circleClass}`}
                >
                  {status === 'good' && !active ? (
                    <Check className="size-3.5" strokeWidth={3} />
                  ) : (
                    index + 1
                  )}
                </span>

                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-1.5 text-[11px] font-extrabold tracking-[0.1em] uppercase select-none">
                    <span className="font-mono tabular-nums">
                      {formatTime(segment.startMs / 1000)}–
                      {formatTime(segment.endMs / 1000)}
                    </span>
                    {concealed ? (
                      checked ? (
                        <span className="rounded-sm border border-foreground bg-accent px-1 text-[11px] tracking-normal">
                          Đã kiểm tra
                        </span>
                      ) : revealed ? (
                        <span className="rounded-sm border border-foreground bg-secondary px-1 text-[11px] tracking-normal">
                          Đã xem
                        </span>
                      ) : skipped ? (
                        <span className="rounded-sm border border-foreground bg-secondary px-1 text-[11px] tracking-normal">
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
                      <span className="text-muted-foreground">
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
                    <span className="mt-1 block text-sm leading-snug font-bold">
                      {segment.text}
                    </span>
                  )}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
