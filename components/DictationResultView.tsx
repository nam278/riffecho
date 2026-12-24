import { WordDiff } from '@/components/WordDiff';
import { dictationRightWords, type DictationResult } from '@/lib/dictation';

/**
 * Shared answer block for the one `DictationResult`: right (near usually included),
 * near, missing and wrong counts, the per-word diff with its ungraded words
 * muted, and the tolerated vs. real extras. Nghe chép and
 * Luyện **Kiểm tra** render the same markup so the two modes cannot drift, and
 * neither calls it a pronunciation score.
 *
 * `extrasLabel` names who produced the typed words: the learner in Nghe chép,
 * **Máy nghe** in Luyện. `showCounts` is off for Xem đáp án, which shows the
 * diff without counting it; a result with nothing graded has no counts either.
 */
export function DictationResultView({
  result,
  extrasLabel = 'Bạn chép',
  showCounts = true,
}: {
  result: DictationResult;
  /** Prefix for real (strict) extras; never for the tolerated edge words. */
  extrasLabel?: string;
  /** False when the diff must not read as a counted answer (Xem đáp án). */
  showCounts?: boolean;
}) {
  return (
    <>
      {/* A sentence of fillers or bleeps has nothing to count. */}
      {showCounts && result.total > 0 ? (
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="text-sm font-black">
            Đúng {dictationRightWords(result)}/{result.total} từ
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
        {/* Only the diff words are lookup text (#210 review): the VI
            counts/labels above and around must not trigger lookup. */}
        <div data-lookup-text="">
          <WordDiff result={result} />
        </div>

        {result.words.some((word) => word.kind === 'ignored') ? (
          <p className="mt-1 text-[12px] leading-snug font-bold text-muted-foreground">
            Chữ mờ không tính điểm.
          </p>
        ) : null}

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
