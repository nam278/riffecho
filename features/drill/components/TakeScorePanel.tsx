import { RotateCcw, Sparkles } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Toggle } from '@/components/ui/toggle';
import { WordDiff } from '@/components/WordDiff';
import type { TakeScoreView } from '@/features/drill/take-score';
import { takeScoreFailureCopy } from '@/features/drill/take-score';

type TakeScorePanelProps = {
  state: TakeScoreView;
  onScore: () => void;
  onIgnoreEdgeExtrasChange: (value: boolean) => void;
};

/**
 * Compact per-take score block inside the Luyện card. It uploads only on the
 * explicit button, labels the result as word accuracy, and never presents a
 * near-miss as correct. The edge-extras toggle recomputes locally.
 */
export function TakeScorePanel({
  state,
  onScore,
  onIgnoreEdgeExtrasChange,
}: TakeScorePanelProps) {
  const scoring = state.status === 'scoring';
  const result = state.status === 'scored' ? state.result : null;
  const transcript = state.status === 'scored' ? state.transcript : null;
  const failureInfo =
    state.failure === null ? null : takeScoreFailureCopy(state.failure);
  const error = state.status === 'error' && failureInfo !== null;
  const retryable = error && failureInfo.retry;
  const actionLabel = scoring
    ? 'Đang nghe bản ghi…'
    : retryable
      ? 'Thử lại'
      : 'Chấm điểm';
  const canPress =
    state.canScore && (!error || failureInfo?.retry === true) && !scoring;

  return (
    <div
      aria-label="Chấm điểm bản ghi"
      className="mt-1.5 rounded-lg border-2 border-dashed border-foreground/40 bg-card/70 p-2"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[10px] font-black tracking-[0.08em] uppercase">
            Chấm điểm
          </p>
          <p className="text-[10px] leading-snug font-bold text-muted-foreground">
            Độ đúng từ, không phải điểm phát âm.
          </p>
        </div>
        {result !== null ? (
          <Button
            aria-label="Chấm lại bản ghi này"
            className="h-7 shrink-0 px-1.5 text-[10px] font-black tracking-[0.06em] uppercase"
            disabled={!state.canScore}
            onClick={onScore}
            size="sm"
            type="button"
            variant="ghost"
          >
            <RotateCcw aria-hidden="true" />
            Chấm lại
          </Button>
        ) : null}
      </div>

      {result !== null && transcript !== null ? (
        <div className="mt-1.5 space-y-1.5">
          {state.hint !== null ? (
            <p className="text-[10px] leading-snug font-bold text-muted-foreground">
              {state.hint}
            </p>
          ) : null}

          {state.targetChanged ? (
            <p className="text-[10px] leading-snug font-bold text-muted-foreground">
              Câu mục tiêu đã đổi sau khi chấm; điểm này vẫn tính theo câu lúc
              ghi.
            </p>
          ) : null}

          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="text-sm font-black">
              Đúng {result.correct}/{result.total} từ ({state.percent ?? 0}%)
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

          <div className="rounded-lg border-2 border-foreground bg-muted/40 p-2">
            <WordDiff className="text-sm" result={result} />

            {result.extras.length > 0 ? (
              <p className="mt-1 text-[12px] leading-snug font-bold text-muted-foreground">
                Từ thừa:{' '}
                <span className="text-destructive line-through decoration-2">
                  {result.extras.join(' ')}
                </span>
              </p>
            ) : null}

            {result.ignoredExtras.length > 0 ? (
              <p className="mt-1 text-[12px] leading-snug font-bold text-muted-foreground">
                Bỏ qua ở hai đầu:{' '}
                <span className="italic">
                  {result.ignoredExtras.join(' ')}
                </span>
              </p>
            ) : null}
          </div>

          <p className="text-[12px] leading-snug font-bold">
            Máy nghe:{' '}
            <span className="text-muted-foreground italic">
              “{transcript}”
            </span>
          </p>

          <div className="flex items-start justify-between gap-2 rounded-lg border border-dashed border-foreground/50 px-2 py-1.5">
            <div className="min-w-0">
              <p className="text-[11px] font-black tracking-[0.08em] uppercase">
                Bỏ qua từ thừa đầu/cuối
              </p>
              <p className="text-[11px] leading-snug font-bold text-muted-foreground">
                Bật: từ thừa ở hai đầu câu không bị tính. Tắt để chấm lại ngay
                từ bản chép đã nghe, không gửi thêm.
              </p>
            </div>
            <Toggle
              aria-label={`Bỏ qua từ thừa đầu/cuối: ${
                state.ignoreEdgeExtras ? 'bật' : 'tắt'
              }. Bấm để ${state.ignoreEdgeExtras ? 'tắt' : 'bật'}`}
              className="h-6 shrink-0 rounded-md border-2 border-foreground px-2 text-[10px] font-black tracking-[0.08em] uppercase data-[pressed]:bg-primary data-[pressed]:text-primary-foreground"
              onPressedChange={onIgnoreEdgeExtrasChange}
              pressed={state.ignoreEdgeExtras}
              size="sm"
              type="button"
            >
              {state.ignoreEdgeExtras ? 'Bật' : 'Tắt'}
            </Toggle>
          </div>

          {result.near > 0 ? (
            <p className="text-[11px] leading-snug font-bold text-muted-foreground">
              Gần đúng: sai một chữ, không tính là đúng.
            </p>
          ) : null}
        </div>
      ) : (
        <div className="mt-1.5 space-y-1">
          {state.hint === null ? (
            <Button
              aria-label={
                retryable
                  ? 'Thử lại chấm điểm bản ghi'
                  : 'Chấm điểm bản ghi bằng Google Gemini'
              }
              className="h-9 w-full text-[11px] font-black tracking-[0.08em] uppercase"
              disabled={!canPress}
              onClick={onScore}
              size="sm"
              type="button"
              variant="outline"
            >
              <Sparkles aria-hidden="true" />
              {actionLabel}
            </Button>
          ) : (
            <Button
              aria-label={state.hint}
              className="h-9 w-full text-[11px] font-black tracking-[0.08em] uppercase"
              disabled
              size="sm"
              type="button"
              variant="outline"
            >
              <Sparkles aria-hidden="true" />
              Chấm điểm
            </Button>
          )}

          {state.hint !== null ? (
            <p className="text-[10px] leading-snug font-bold text-muted-foreground">
              {state.hint}
            </p>
          ) : null}

          {error && failureInfo !== null ? (
            <p
              className="text-[11px] leading-snug font-bold text-destructive"
              role="alert"
            >
              {failureInfo.text}
            </p>
          ) : null}

          {!scoring && state.hint === null && !error ? (
            <p className="text-[10px] leading-snug font-bold text-muted-foreground">
              Bản ghi chỉ được gửi tới Google Gemini khi bạn bấm Chấm điểm.
            </p>
          ) : null}

          {scoring ? (
            <p
              aria-live="polite"
              className="text-[10px] leading-snug font-bold text-muted-foreground"
              role="status"
            >
              Đang nghe bản ghi và so với câu mục tiêu…
            </p>
          ) : null}
        </div>
      )}
    </div>
  );
}
