/**
 * Nghe chép card (mobile port of the extension DictationCard): rate toggle,
 * one-pass play/replay, typing area (no autofocus), Kiểm tra with the shared
 * word-level diff, Xem đáp án reveal, Thử lại, and the Câu trước/Câu sau/
 * Bỏ qua nav row. The answer stays hidden until check or reveal.
 */
import {
  DICTATION_RATES,
  dictationWordCount,
  type DictationEntry,
  type DictationRate,
  type DictationResult,
  type DictationWordKind,
} from '@riff/lib/dictation';
import type { Segment } from '@riff/lib/messages';

const WORD_CLASS: Record<DictationWordKind, string> = {
  correct: 'text-stone-900 dark:text-stone-100',
  near: 'rounded-sm bg-amber-200 px-0.5 text-stone-900 underline decoration-2 decoration-dotted decoration-amber-700 underline-offset-4',
  missing:
    'text-red-700 underline decoration-2 decoration-red-400 underline-offset-4 dark:text-red-400',
  wrong: 'text-red-700 dark:text-red-400',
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
  const fmt = (ms: number) => {
    const s = Math.floor(ms / 1000);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  };
  return `${fmt(segment.startMs)}–${fmt(segment.endMs)}`;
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
  const canCheck = !disabled && !answered && typedWords > 0;
  const canPrevious = currentIndex > 0;
  const canNext = currentIndex < total - 1;

  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[11px] font-black tracking-[0.12em] text-stone-500 dark:text-stone-400 uppercase">
            Nghe chép
          </p>
          <h2 className="text-2xl leading-tight font-black">
            Câu {currentIndex + 1}/{total}
          </h2>
          <p className="text-xs font-bold text-stone-500 dark:text-stone-400 tabular-nums">
            {formatRange(segment)}
          </p>
        </div>
        {checked !== null ? (
          <StatusChip label="Đã kiểm tra" tone="amber" />
        ) : revealed !== null ? (
          <StatusChip label="Đã xem đáp án" tone="stone" />
        ) : entry?.status === 'skipped' ? (
          <StatusChip label="Đã bỏ qua" tone="stone" />
        ) : null}
      </div>

      <div className="flex items-center justify-between gap-2">
        <div aria-label="Tốc độ nghe" className="flex gap-1" role="group">
          {DICTATION_RATES.map((value) => (
            <button
              aria-pressed={rate === value}
              className={`min-h-[44px] rounded-lg border-2 border-stone-800 dark:border-stone-600 px-3 text-sm font-black disabled:opacity-40 ${
                rate === value
                  ? 'bg-stone-900 text-white dark:bg-amber-300 dark:text-stone-900'
                  : 'bg-white dark:bg-stone-900'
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
          className="min-h-[44px] rounded-lg border-2 border-stone-800 bg-amber-300 px-4 font-black text-stone-900 disabled:opacity-40 dark:border-stone-600"
          disabled={disabled || playing}
          onClick={onPlay}
          type="button"
        >
          {playing ? 'Đang phát…' : hasPlayed ? '▶ Phát lại' : '▶ Nghe câu'}
        </button>
      </div>

      <textarea
        aria-label={`Chép câu ${currentIndex + 1}`}
        className="min-h-24 w-full resize-none rounded-xl border-2 border-stone-800 dark:border-stone-600 bg-white dark:bg-stone-900 px-3 py-2.5 text-base font-bold disabled:opacity-40"
        disabled={disabled}
        onChange={(event) => onDraftChange(event.target.value)}
        placeholder="Nhập những gì bạn nghe được…"
        readOnly={answered}
        value={draft}
      />

      {answered ? (
        <div aria-live="polite" className="flex flex-col gap-2">
          {result === null ? (
            <p className="rounded-xl border-2 border-stone-800 dark:border-stone-600 bg-white dark:bg-stone-900 p-3 text-base leading-relaxed font-bold">
              {segment.text}
            </p>
          ) : (
            <DictationResultBlock
              result={result}
              showCounts={checked !== null}
            />
          )}
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs leading-snug font-bold text-stone-500 dark:text-stone-400">
              {revealed !== null
                ? 'Đã xem đáp án — không tính điểm. Thử lại để chép lại từ đầu.'
                : result !== null && result.near > 0
                  ? 'Gần đúng: sai một chữ, không tính là đúng.'
                  : ''}
            </p>
            <button
              className="min-h-[44px] shrink-0 rounded-lg border-2 border-stone-800 dark:border-stone-600 bg-white dark:bg-stone-900 px-3 font-black disabled:opacity-40"
              disabled={disabled}
              onClick={onRetry}
              type="button"
            >
              Thử lại
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs leading-snug font-bold text-stone-500 dark:text-stone-400">
            {typedWords > 0
              ? `${typedWords} từ đã gõ`
              : 'Nghe câu rồi gõ lại những gì bạn nghe được.'}
          </p>
          <div className="flex gap-1.5">
            <button
              className="min-h-[44px] rounded-lg border-2 border-stone-800 dark:border-stone-600 bg-white dark:bg-stone-900 px-3 font-black disabled:opacity-40"
              disabled={disabled}
              onClick={onReveal}
              type="button"
            >
              Xem đáp án
            </button>
            <button
              className="min-h-[44px] rounded-lg border-2 border-stone-800 bg-stone-900 px-4 font-black text-white disabled:opacity-40 dark:border-stone-600 dark:bg-amber-300 dark:text-stone-900"
              disabled={!canCheck}
              onClick={onCheck}
              type="button"
            >
              Kiểm tra
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-3 gap-1.5">
        <button
          aria-label="Câu trước"
          className="min-h-[44px] rounded-lg border-2 border-stone-800 dark:border-stone-600 bg-white dark:bg-stone-900 px-1 text-sm font-black disabled:opacity-40"
          disabled={disabled || !canPrevious}
          onClick={onPrevious}
          type="button"
        >
          ← Câu trước
        </button>
        <button
          aria-label="Câu sau"
          className="min-h-[44px] rounded-lg border-2 border-stone-800 dark:border-stone-600 bg-white dark:bg-stone-900 px-1 text-sm font-black disabled:opacity-40"
          disabled={disabled || !canNext}
          onClick={onNext}
          type="button"
        >
          Câu sau →
        </button>
        <button
          aria-label="Bỏ qua câu này"
          className="min-h-[44px] rounded-lg border-2 border-stone-800 dark:border-stone-600 bg-white dark:bg-stone-900 px-1 text-sm font-black disabled:opacity-40"
          disabled={disabled}
          onClick={onSkip}
          type="button"
        >
          Bỏ qua »
        </button>
      </div>

      {answered ? null : (
        <p className="text-xs leading-snug font-bold text-stone-500 dark:text-stone-400">
          Đáp án đang ẩn cho tới khi bạn kiểm tra hoặc xem đáp án.
        </p>
      )}
    </section>
  );
}

function StatusChip({ label, tone }: { label: string; tone: 'amber' | 'stone' }) {
  return (
    <span
      className={`shrink-0 rounded-md border-2 border-stone-800 px-2 py-1 text-[11px] font-black dark:border-stone-600 ${
        tone === 'amber'
          ? 'bg-amber-200 text-stone-900'
          : 'bg-stone-200 text-stone-900 dark:bg-stone-700 dark:text-stone-100'
      }`}
    >
      {label}
    </span>
  );
}

function DictationResultBlock({
  result,
  showCounts,
}: {
  result: DictationResult;
  showCounts: boolean;
}) {
  return (
    <div className="flex flex-col gap-2">
      {showCounts ? (
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="text-sm font-black">
            Đúng {result.correct}/{result.total} từ
          </span>
          {result.near > 0 ? (
            <span className="rounded-md border-2 border-stone-800 bg-amber-200 px-1.5 text-[11px] font-black text-stone-900 dark:border-stone-600">
              {result.near} gần đúng
            </span>
          ) : null}
          {result.missing > 0 ? (
            <span className="text-[11px] font-black text-red-700 dark:text-red-400">
              {result.missing} thiếu
            </span>
          ) : null}
          {result.wrong > 0 ? (
            <span className="text-[11px] font-black text-red-700 dark:text-red-400">
              {result.wrong} sai
            </span>
          ) : null}
        </div>
      ) : null}
      <div className="rounded-xl border-2 border-stone-800 dark:border-stone-600 bg-white dark:bg-stone-900 p-3">
        <p className="text-base leading-relaxed font-bold">
          {result.words.map((word, index) => (
            <span key={`${index}-${word.display}`}>
              {word.separator}
              <span className={WORD_CLASS[word.kind]}>{word.display}</span>
            </span>
          ))}
        </p>
        {result.extras.length > 0 ? (
          <p className="mt-1 text-xs leading-snug font-bold text-stone-500 dark:text-stone-400">
            Bạn chép:{' '}
            <span className="text-red-700 dark:text-red-400 line-through decoration-2">
              {result.extras.join(' ')}
            </span>
          </p>
        ) : null}
        {result.ignoredExtras.length > 0 ? (
          <p className="mt-1 text-xs leading-snug font-bold text-stone-500 dark:text-stone-400">
            Ngoài câu (bỏ qua):{' '}
            <span className="italic">{result.ignoredExtras.join(' ')}</span>
          </p>
        ) : null}
      </div>
    </div>
  );
}
