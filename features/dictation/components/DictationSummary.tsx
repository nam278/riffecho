import { RotateCcw, Trophy } from 'lucide-react';
import { useEffect, useRef } from 'react';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import type { DictationSummary as DictationSummaryCounts } from '@/lib/dictation';

type DictationSummaryProps = {
  summary: DictationSummaryCounts;
  disabled: boolean;
  onRestart: () => void;
};

/**
 * End-of-queue summary (v1.10, issue #50). Rendered below the dictation card
 * and concealed queue once every sentence has an entry, so the last checked or
 * revealed answer (with Thử lại) stays visible. The summary is a terminal
 * recap; only checked entries feed the accuracy line.
 */
export function DictationSummary({
  summary,
  disabled,
  onRestart,
}: DictationSummaryProps) {
  // The recap lands under the whole queue, with the card taking most of the
  // panel: bring it into view once, when it appears.
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.scrollIntoView({ block: 'start' });
  }, []);

  return (
    // `Card` takes no ref, so the box around it is what scrolls into view.
    <div ref={ref}>
      <Card
        aria-live="polite"
        className="comic-panel gap-3 border-2 border-foreground bg-card ring-0"
        size="sm"
      >
        <CardHeader className="gap-1">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <span className="text-[11px] font-black tracking-[0.12em] text-muted-foreground uppercase">
                Nghe chép
              </span>
              <CardTitle className="comic-title mt-0.5 text-2xl leading-none">
                Xong cả video
              </CardTitle>
            </div>
            <span className="grid size-11 shrink-0 place-items-center rounded-full border-2 border-foreground bg-accent shadow-[3px_3px_0_0_var(--foreground)]">
              <Trophy aria-hidden="true" className="size-5" />
            </span>
          </div>
        </CardHeader>

        <CardContent className="flex flex-col gap-3">
          <p className="text-base leading-snug font-black">
            Đã chép {summary.attempted}/{summary.total}
            {summary.words > 0 ? (
              <>
                {' · '}
                Đúng {summary.correct}/{summary.words} từ
                {' · '}
                gần đúng {summary.near}
              </>
            ) : null}
            {' · '}
            đã xem {summary.revealed}
            {' · '}
            bỏ qua {summary.skipped}
          </p>
          <p className="text-[11px] leading-snug font-bold text-muted-foreground">
            Câu đã xem đáp án và câu bỏ qua không được tính vào độ chính xác.
          </p>
          <Button
            className="self-start"
            disabled={disabled}
            onClick={onRestart}
            size="sm"
            type="button"
          >
            <RotateCcw aria-hidden="true" />
            Làm lại từ đầu
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
