/**
 * End-of-queue summary — mobile port of the extension's DictationSummary:
 * comic-panel card, eyebrow + comic title + Trophy badge, one-line stats
 * with `·` separators (no percent, matching the extension), Làm lại từ đầu
 * primary action. Về Home is the one mobile addition (route structure).
 * Only checked entries feed accuracy.
 */
import { RotateCcw, Trophy } from 'lucide-react';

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
  return (
    <section aria-live="polite" className="comic-panel flex flex-col gap-3 p-3">
      <div className="flex flex-col gap-1">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[11px] font-black tracking-[0.12em] text-muted-foreground uppercase">
              Nghe chép
            </p>
            <h2 className="comic-title mt-0.5 text-2xl leading-none">
              Xong cả video
            </h2>
          </div>
          <span
            aria-hidden="true"
            className="grid size-11 shrink-0 place-items-center rounded-full border-2 border-foreground bg-accent shadow-[3px_3px_0_0_var(--foreground)]"
          >
            <Trophy className="size-5" />
          </span>
        </div>
      </div>

      <div className="flex flex-col gap-3">
        <p className="text-base leading-snug font-black">
          Đã chép {summary.attempted}/{summary.total}
          {' · '}
          Đúng {summary.correct}/{summary.words} từ
          {' · '}gần đúng {summary.near}
          {' · '}đã xem {summary.revealed}
          {' · '}bỏ qua {summary.skipped}
        </p>
        <p className="text-[11px] leading-snug font-bold text-muted-foreground">
          Câu đã xem đáp án và câu bỏ qua không được tính vào độ chính xác.
        </p>
        <div className="flex gap-2">
          <button
            className="btn-press min-h-[44px] flex-1 rounded-lg bg-primary px-3 text-sm text-primary-foreground"
            onClick={onRestart}
            type="button"
          >
            <RotateCcw aria-hidden="true" className="size-4" />
            Làm lại từ đầu
          </button>
          <button
            className="btn-press min-h-[44px] flex-1 rounded-lg bg-background px-3 text-sm text-foreground"
            onClick={onHome}
            type="button"
          >
            Về Home
          </button>
        </div>
      </div>
    </section>
  );
}
