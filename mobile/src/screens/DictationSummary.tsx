/**
 * End-of-queue summary (mobile port of the extension DictationSummary):
 * attempted/total, correct words + ratio, near/revealed/skipped counts, with
 * Làm lại từ đầu and Về Home actions. Only checked entries feed accuracy.
 */
import type { DictationSummary as DictationSummaryCounts } from '@riff/lib/dictation';

type DictationSummaryProps = {
  summary: DictationSummaryCounts;
  onRestart: () => void;
  onHome: () => void;
};

export function DictationSummary({
  summary,
  onRestart,
  onHome,
}: DictationSummaryProps) {
  const percent =
    summary.words > 0
      ? Math.round((summary.correct / summary.words) * 100)
      : null;

  return (
    <section
      aria-live="polite"
      className="rounded-xl border-2 border-stone-800 bg-amber-100 p-3 dark:border-stone-600 dark:bg-stone-900"
    >
      <h2 className="text-xl font-black">Xong cả video</h2>
      <p className="mt-1 text-base leading-snug font-black">
        Đã chép {summary.attempted}/{summary.total} câu
      </p>
      <p className="mt-0.5 text-base leading-snug font-black">
        Đúng {summary.correct}/{summary.words} từ
        {percent !== null ? ` (${percent}%)` : ''}
      </p>
      <p className="mt-0.5 text-sm font-bold text-stone-600 dark:text-stone-400">
        Gần đúng {summary.near} · Đã xem đáp án {summary.revealed} · Bỏ qua{' '}
        {summary.skipped}
      </p>
      <p className="mt-1 text-xs leading-snug font-bold text-stone-500 dark:text-stone-400">
        Câu đã xem đáp án và câu bỏ qua không được tính vào độ chính xác.
      </p>
      <div className="mt-3 flex gap-2">
        <button
          className="min-h-[44px] flex-1 rounded-lg border-2 border-stone-800 bg-stone-900 px-3 font-black text-white dark:border-stone-600 dark:bg-amber-300 dark:text-stone-900"
          onClick={onRestart}
          type="button"
        >
          Làm lại từ đầu
        </button>
        <button
          className="min-h-[44px] flex-1 rounded-lg border-2 border-stone-800 bg-white px-3 font-black dark:border-stone-600 dark:bg-stone-900"
          onClick={onHome}
          type="button"
        >
          Về Home
        </button>
      </div>
    </section>
  );
}
