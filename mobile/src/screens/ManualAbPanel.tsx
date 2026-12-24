/**
 * Manual A/B panel — mobile port of the extension's `ManualAbPanel`
 * presentation and copy, adapted for a phone (#175): the same A/B point
 * cards and ≥0,5s rule, but session-only (no saved-marks list or Lưu mốc —
 * the draft resets on video change per spec §6.9) and every target is
 * ≥44pt (spec §10). `Nghe thử` plays the range once, like a captioned
 * sentence; `Luyện đoạn này` hands the range to the shared DrillCard.
 */
import { LoaderCircle, Minus, Play, Plus, Scissors, Square } from 'lucide-react';

import { Badge } from '@riff/components/ui/badge';
import { Button } from '@riff/components/ui/button';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@riff/components/ui/card';
import { formatTimeMs } from '@riff/lib/format';

import {
  MANUAL_NUDGE_MS,
  MIN_MANUAL_SPAN_MS,
  isManualRangeValid,
  type ManualDraft,
} from '@/state/manual-ab';

type ManualAbPanelProps = {
  currentTimeMs: number;
  draft: ManualDraft;
  disabled?: boolean;
  playing?: boolean;
  /** The preview is running but the video has not moved yet. */
  loading?: boolean;
  /** This video cannot play here. */
  soundDisabled?: boolean;
  onSetA: () => void;
  onSetB: () => void;
  onNudge: (which: 'a' | 'b', deltaMs: number) => void;
  onPlayPreview: () => void;
  onStopPreview: () => void;
  onStartTraining: () => void;
};

function MarkCard({
  label,
  value,
  disabled,
  onSet,
  onNudge,
}: {
  label: 'A' | 'B';
  value: number | null;
  disabled: boolean;
  onSet: () => void;
  onNudge: (deltaMs: number) => void;
}) {
  const name = label === 'A' ? 'điểm bắt đầu' : 'điểm kết thúc';

  return (
    <div className="rounded-lg border-2 border-foreground bg-muted/50 px-2 py-1.5">
      <div className="flex items-baseline justify-between gap-1">
        <span className="text-[11px] font-black tracking-[0.12em] uppercase">
          {label}
        </span>
        <span className="font-mono text-sm font-black tabular-nums">
          {value === null ? '—' : formatTimeMs(value, true)}
        </span>
      </div>

      <div className="mt-1.5 flex items-center gap-1">
        <Button
          aria-label={`Lùi ${name} 0,1 giây`}
          className="size-11 shrink-0"
          disabled={disabled || value === null}
          onClick={() => onNudge(-MANUAL_NUDGE_MS)}
          size="icon"
          type="button"
          variant="outline"
        >
          <Minus aria-hidden="true" className="size-4" />
        </Button>
        <Button
          aria-label={`Đặt ${name} tại thời điểm hiện tại`}
          className="min-h-11 min-w-0 flex-1 px-1 text-[11px] font-black uppercase"
          disabled={disabled}
          onClick={onSet}
          type="button"
          variant="secondary"
        >
          Đặt {label}
        </Button>
        <Button
          aria-label={`Tiến ${name} 0,1 giây`}
          className="size-11 shrink-0"
          disabled={disabled || value === null}
          onClick={() => onNudge(MANUAL_NUDGE_MS)}
          size="icon"
          type="button"
          variant="outline"
        >
          <Plus aria-hidden="true" className="size-4" />
        </Button>
      </div>
    </div>
  );
}

export function ManualAbPanel({
  currentTimeMs,
  draft,
  disabled = false,
  playing = false,
  loading = false,
  soundDisabled = false,
  onSetA,
  onSetB,
  onNudge,
  onPlayPreview,
  onStopPreview,
  onStartTraining,
}: ManualAbPanelProps) {
  const valid = isManualRangeValid(draft);
  const missing = draft.aMs === null || draft.bMs === null;

  return (
    <Card
      className="comic-panel gap-2 border-2 border-foreground bg-card ring-0"
      size="sm"
    >
      <CardHeader className="gap-1 px-3">
        <div className="flex items-center gap-2">
          <Scissors aria-hidden="true" className="size-4 shrink-0" />
          <CardTitle className="comic-title text-xl leading-none">
            Tự đặt A/B
          </CardTitle>
          <Badge
            className="border-2 border-foreground bg-accent text-[11px] font-black"
            variant="secondary"
          >
            Thủ công
          </Badge>
          <span className="ml-auto font-mono text-[11px] font-bold tabular-nums text-muted-foreground">
            {formatTimeMs(currentTimeMs, true)}
          </span>
        </div>
        <p className="text-[11px] leading-snug font-bold text-muted-foreground">
          Tua video tới đoạn cần luyện, đặt A (bắt đầu) và B (kết thúc), dài
          ít nhất 0,5 giây.
        </p>
      </CardHeader>

      <CardContent className="flex flex-col gap-2 px-3">
        <div className="grid grid-cols-2 gap-2">
          <MarkCard
            disabled={disabled}
            label="A"
            onNudge={(delta) => onNudge('a', delta)}
            onSet={onSetA}
            value={draft.aMs}
          />
          <MarkCard
            disabled={disabled}
            label="B"
            onNudge={(delta) => onNudge('b', delta)}
            onSet={onSetB}
            value={draft.bMs}
          />
        </div>

        {!valid ? (
          <p className="text-[11px] font-bold text-muted-foreground" role="status">
            {missing
              ? 'Đặt đủ A và B để luyện.'
              : `B phải sau A ít nhất ${(MIN_MANUAL_SPAN_MS / 1000).toString().replace('.', ',')} giây.`}
          </p>
        ) : null}

        <div className="grid grid-cols-2 gap-1.5">
          <Button
            aria-busy={(playing && loading) || undefined}
            aria-label={
              !playing
                ? 'Nghe thử đoạn A/B một lượt'
                : loading
                  ? 'Đang tải… Chạm để dừng'
                  : 'Dừng phát'
            }
            className="min-h-11 min-w-0 px-3 text-sm"
            disabled={!playing && (disabled || soundDisabled || !valid)}
            onClick={playing ? onStopPreview : onPlayPreview}
            type="button"
            variant="outline"
          >
            {!playing ? (
              <Play aria-hidden="true" className="size-4 fill-current" />
            ) : loading ? (
              <LoaderCircle
                aria-hidden="true"
                className="size-4 animate-spin motion-reduce:animate-none"
              />
            ) : (
              <Square aria-hidden="true" className="size-4 fill-current" />
            )}
            {!playing ? 'Nghe thử' : loading ? 'Đang tải…' : 'Dừng'}
          </Button>
          <Button
            aria-label="Luyện đoạn A/B vừa đặt"
            className="min-h-11 min-w-0 px-3 text-sm"
            disabled={disabled || !valid}
            onClick={onStartTraining}
            type="button"
          >
            Luyện đoạn này
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
