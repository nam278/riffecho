/**
 * Nghe chép card — mobile port of the extension's DictationCard
 * (`features/dictation/components/DictationCard.tsx`): same comic-panel
 * presentation, header/status order, rate pill and copy. Mobile deltas per
 * spec: explicit first-play tap instead of autoplay on entry (no sentence
 * autofocus), 44pt targets, no Enter shortcuts or translation line (P3).
 * The answer stays hidden until check or reveal.
 */
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Eye,
  Headphones,
  RotateCcw,
  SkipForward,
} from 'lucide-react';

import {
  DICTATION_RATES,
  dictationWordCount,
  type DictationEntry,
  type DictationRate,
  type DictationResult,
  type DictationWordKind,
} from '@riff/lib/dictation';
import { formatTimeMs } from '@riff/lib/format';
import type { Segment } from '@riff/lib/messages';

/* Verbatim from the extension's components/WordDiff.tsx. */
const WORD_CLASS: Record<DictationWordKind, string> = {
  correct: 'text-foreground',
  near: 'rounded-sm bg-secondary px-0.5 text-secondary-foreground underline decoration-2 decoration-dotted underline-offset-4',
  missing:
    'text-destructive underline decoration-destructive/60 decoration-2 underline-offset-4',
  wrong: 'text-destructive',
};

type DictationCardProps = {
  segment: Segment;
  currentIndex: number;
  total: number;
  rate: DictationRate;
  draft: string;
  entry: DictationEntry | null;
  disabled: boolean;
  playing: boolean;
  hasPlayed: boolean;
  onPlay: () => void;
  onRateChange: (rate: DictationRate) => void;
  onDraftChange: (text: string) => void;
  onCheck: () => void;
  onReveal: () => void;
  onRetry: () => void;
  onPrevious: () => void;
  onNext: () => void;
  onSkip: () => void;
};

function formatRange(segment: Segment): string {
  return `${formatTimeMs(segment.startMs)}–${formatTimeMs(segment.endMs)}`;
}

export function DictationCard({
  segment,
  currentIndex,
  total,
  rate,
  draft,
  entry,
  disabled,
  playing,
  hasPlayed,
  onPlay,
  onRateChange,
  onDraftChange,
  onCheck,
  onReveal,
  onRetry,
  onPrevious,
  onNext,
  onSkip,
}: DictationCardProps) {
  const checked = entry?.status === 'checked' ? entry : null;
  const revealed = entry?.status === 'revealed' ? entry : null;
  const answered = checked !== null || revealed !== null;
  const result: DictationResult | null =
    checked?.result ?? revealed?.result ?? null;
  const typedWords = dictationWordCount(draft);
  const targetWords = dictationWordCount(segment.text);
  const canCheck = !disabled && !answered && typedWords > 0;
  const canPrevious = currentIndex > 0;
  const canNext = currentIndex < total - 1;

  return (
    <section className="comic-panel flex flex-col gap-3 p-3">
      <div className="flex flex-col gap-1">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[11px] font-black tracking-[0.12em] text-muted-foreground uppercase">
              Nghe chép
            </p>
            <h2 className="comic-title mt-0.5 text-2xl leading-none">
              Câu {currentIndex + 1}/{total}
            </h2>
            <p className="mt-1 font-mono text-[11px] font-extrabold tracking-[0.1em] text-muted-foreground tabular-nums">
              {formatRange(segment)}
            </p>
          </div>
          <span
            aria-hidden="true"
            className="grid size-11 shrink-0 place-items-center rounded-full border-2 border-foreground bg-secondary shadow-[3px_3px_0_0_var(--foreground)]"
          >
            <Headphones className="size-5" />
          </span>
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] font-extrabold tracking-[0.1em] uppercase">
          {checked !== null ? (
            <span className="rounded-sm border border-foreground bg-accent px-1 tracking-normal">
              Đã kiểm tra
            </span>
          ) : revealed !== null ? (
            <span className="rounded-sm border border-foreground bg-secondary px-1 tracking-normal">
              Đã xem đáp án
            </span>
          ) : entry?.status === 'skipped' ? (
            <span className="rounded-sm border border-foreground bg-secondary px-1 tracking-normal">
              Đã bỏ qua
            </span>
          ) : null}
        </div>
      </div>

      <div className="flex flex-col gap-2.5">
        <div className="flex items-center justify-between gap-2">
          <div
            aria-label="Tốc độ nghe"
            className="comic-shadow-sm flex gap-0.5 rounded-lg border-2 border-foreground bg-card p-0.5"
            role="group"
          >
            {DICTATION_RATES.map((value) => (
              <button
                aria-pressed={rate === value}
                className={`min-h-[44px] min-w-[44px] rounded-md px-2 text-sm font-black disabled:opacity-50 ${
                  rate === value
                    ? 'bg-primary text-primary-foreground'
                    : 'text-foreground'
                }`}
                disabled={disabled}
                key={value}
                onClick={() => onRateChange(value)}
                type="button"
              >
                {value}x
              </button>
            ))}
          </div>
          <button
            className="btn-press min-h-[44px] rounded-lg bg-background px-3 text-sm text-foreground"
            disabled={disabled || playing}
            onClick={onPlay}
            type="button"
          >
            <RotateCcw aria-hidden="true" className="size-4" />
            {playing ? 'Đang phát…' : hasPlayed ? 'Phát lại' : 'Nghe câu'}
          </button>
        </div>

        <textarea
          aria-label={`Chép câu ${currentIndex + 1}`}
          className="min-h-24 w-full resize-none rounded-xl border-2 border-foreground bg-card px-3 py-2.5 text-base font-bold text-card-foreground disabled:opacity-50"
          disabled={disabled}
          onChange={(event) => onDraftChange(event.target.value)}
          placeholder="Gõ lại cả câu bạn nghe được…"
          readOnly={answered}
          value={draft}
        />

        {answered ? (
          <div aria-live="polite" className="flex flex-col gap-2">
            {result === null ? (
              <div className="rounded-lg border-2 border-foreground bg-muted/40 p-2">
                <p className="text-base leading-relaxed font-bold">
                  {segment.text}
                </p>
              </div>
            ) : (
              <DictationResultBlock
                result={result}
                showCounts={checked !== null}
              />
            )}

            {revealed !== null ? (
              <p className="text-[11px] leading-snug font-bold text-muted-foreground">
                Đã xem đáp án — không tính điểm.
              </p>
            ) : null}

            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] leading-snug font-bold text-muted-foreground">
                {checked !== null
                  ? 'Gần đúng: sai một chữ, không tính là đúng.'
                  : 'Thử lại để chép lại câu này từ đầu.'}
              </p>
              <button
                className="btn-press min-h-[44px] shrink-0 rounded-lg bg-background px-3 text-sm text-foreground"
                disabled={disabled}
                onClick={onRetry}
                type="button"
              >
                <RotateCcw aria-hidden="true" className="size-4" />
                Thử lại
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11px] leading-snug font-bold text-muted-foreground">
              {targetWords > 0
                ? `${targetWords} từ cần chép`
                : 'Câu này chưa có từ để chép.'}
            </p>
            <div className="flex items-center gap-1.5">
              <button
                className="btn-press min-h-[44px] rounded-lg bg-background px-3 text-sm text-foreground"
                disabled={disabled}
                onClick={onReveal}
                type="button"
              >
                <Eye aria-hidden="true" className="size-4" />
                Xem đáp án
              </button>
              <button
                className="btn-press min-h-[44px] rounded-lg bg-primary px-3 text-sm text-primary-foreground"
                disabled={!canCheck}
                onClick={onCheck}
                type="button"
              >
                <Check aria-hidden="true" className="size-4" />
                Kiểm tra
              </button>
            </div>
          </div>
        )}

        <div className="grid grid-cols-3 gap-1.5">
          <button
            aria-label="Câu trước"
            className="btn-press min-h-[44px] rounded-lg bg-background px-1 text-sm text-foreground"
            disabled={disabled || !canPrevious}
            onClick={onPrevious}
            type="button"
          >
            <ChevronLeft aria-hidden="true" className="size-4" />
            Câu trước
          </button>
          <button
            aria-label="Câu sau"
            className="btn-press min-h-[44px] rounded-lg bg-background px-1 text-sm text-foreground"
            disabled={disabled || !canNext}
            onClick={onNext}
            type="button"
          >
            Câu sau
            <ChevronRight aria-hidden="true" className="size-4" />
          </button>
          <button
            aria-label="Bỏ qua câu này"
            className="btn-press min-h-[44px] rounded-lg bg-background px-1 text-sm text-foreground"
            disabled={disabled}
            onClick={onSkip}
            type="button"
          >
            <SkipForward aria-hidden="true" className="size-4" />
            Bỏ qua
          </button>
        </div>

        {answered ? null : (
          <p className="text-[11px] leading-snug font-bold text-muted-foreground">
            Toàn bộ chữ đang ẩn cho tới khi bạn kiểm tra hoặc xem đáp án.
          </p>
        )}
      </div>
    </section>
  );
}

/* Mirrors the extension's components/DictationResultView.tsx (shared with
   Luyện Kiểm tra via `extrasLabel`). */
export function DictationResultBlock({
  result,
  showCounts,
  extrasLabel = 'Bạn chép',
}: {
  result: DictationResult;
  showCounts: boolean;
  extrasLabel?: string;
}) {
  return (
    <>
      {showCounts ? (
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="text-sm font-black">
            Đúng {result.correct}/{result.total} từ
          </span>
          {result.near > 0 ? (
            <span className="rounded-sm border border-foreground bg-secondary px-1 text-[11px] font-extrabold">
              {result.near} gần đúng
            </span>
          ) : null}
          {result.missing > 0 ? (
            <span className="text-[11px] font-bold text-destructive">
              {result.missing} thiếu
            </span>
          ) : null}
          {result.wrong > 0 ? (
            <span className="text-[11px] font-bold text-destructive">
              {result.wrong} sai
            </span>
          ) : null}
        </div>
      ) : null}
      <div className="rounded-lg border-2 border-foreground bg-muted/40 p-2">
        <p className="text-base leading-relaxed font-bold">
          {result.words.map((word, index) => (
            <span key={`${index}-${word.display}`}>
              {word.separator}
              <span className={WORD_CLASS[word.kind]}>{word.display}</span>
            </span>
          ))}
        </p>
        {result.extras.length > 0 ? (
          <p className="mt-1 text-[12px] leading-snug font-bold text-muted-foreground">
            {extrasLabel}:{' '}
            <span className="text-destructive line-through decoration-2">
              {result.extras.join(' ')}
            </span>
          </p>
        ) : null}
        {result.ignoredExtras.length > 0 ? (
          <p className="mt-1 text-[12px] leading-snug font-bold text-muted-foreground">
            Ngoài câu (bỏ qua):{' '}
            <span className="italic">{result.ignoredExtras.join(' ')}</span>
          </p>
        ) : null}
      </div>
    </>
  );
}
