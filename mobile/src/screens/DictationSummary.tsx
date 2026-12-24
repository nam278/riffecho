/**
 * End-of-queue summary — mobile port of the extension's DictationSummary:
 * comic-panel card, eyebrow + comic title + Trophy badge, one-line stats
 * with `·` separators (no percent, matching the extension), Làm lại từ đầu
 * primary action. Về Home is the one mobile addition (route structure).
 * Only checked entries feed accuracy.
 */
import { RotateCcw, Trophy } from 'lucide-react';

import { Button } from '@riff/components/ui/button';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@riff/components/ui/card';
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
    <Card
      aria-live="polite"
      className="comic-panel shrink-0 gap-3 border-2 border-foreground bg-card ring-0"
      size="sm"
    >
      <CardHeader className="gap-1 px-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[11px] font-black tracking-[0.12em] text-muted-foreground uppercase">
              Nghe chép
            </p>
            <CardTitle
              aria-level={2}
              className="comic-title mt-0.5 text-2xl leading-none"
              role="heading"
            >
              Xong cả video
            </CardTitle>
          </div>
          <span
            aria-hidden="true"
            className="grid size-11 shrink-0 place-items-center rounded-full border-2 border-foreground bg-accent shadow-[3px_3px_0_0_var(--foreground)]"
          >
            <Trophy className="size-5" />
          </span>
        </div>
      </CardHeader>

      <CardContent className="flex flex-col gap-3 px-3">
        <p className="text-base leading-snug font-black">
          Đã chép {summary.attempted}/{summary.total}
          {summary.words > 0 ? (
            <>
              {' · '}
              Đúng {summary.correct}/{summary.words} từ
              {' · '}gần đúng {summary.near}
            </>
          ) : null}
          {' · '}đã xem {summary.revealed}
          {' · '}bỏ qua {summary.skipped}
        </p>
        <p className="text-[11px] leading-snug font-bold text-muted-foreground">
          Câu đã xem đáp án và câu bỏ qua không được tính vào độ chính xác.
        </p>
        <div className="flex gap-2">
          <Button
            className="min-h-11 flex-1 px-3 text-sm"
            onClick={onRestart}
            type="button"
          >
            <RotateCcw aria-hidden="true" className="size-4" />
            Làm lại từ đầu
          </Button>
          <Button
            className="min-h-11 flex-1 px-3 text-sm"
            onClick={onHome}
            type="button"
            variant="outline"
          >
            Về Home
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
