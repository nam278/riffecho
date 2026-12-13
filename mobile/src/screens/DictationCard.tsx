/**
 * Nghe chép card — mobile port of the extension's DictationCard
 * (`features/dictation/components/DictationCard.tsx`): comic-panel
 * presentation, rate pill and copy. Mobile deltas per spec: explicit
 * first-play tap instead of autoplay on entry (no sentence autofocus),
 * 44pt targets, no Enter shortcuts or translation line (P3), and a
 * compact one-row header (title + time range + status chip; no eyebrow
 * or decorative icon) + shorter textarea once answered (layout review).
 * The answer stays hidden until check or reveal. The checked/revealed diff
 * renders the extension's shared `components/DictationResultView` directly.
 */
import { Check, Eye, RotateCcw } from 'lucide-react';

import { DictationResultView } from '@riff/components/DictationResultView';
import { SentenceNavRow } from '@riff/components/SentenceNavRow';
import { Button } from '@riff/components/ui/button';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@riff/components/ui/card';
import { Textarea } from '@riff/components/ui/textarea';
import {
  ToggleGroup,
  ToggleGroupItem,
} from '@riff/components/ui/toggle-group';
import {
  DICTATION_RATES,
  dictationWordCount,
  type DictationEntry,
  type DictationRate,
  type DictationResult,
} from '@riff/lib/dictation';
import { formatTimeMs } from '@riff/lib/format';
import type { Segment } from '@riff/lib/messages';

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
  const canCheck = !disabled && !answered && typedWords > 0;
  const canPrevious = currentIndex > 0;
  const canNext = currentIndex < total - 1;

  return (
    <Card
      className="comic-panel gap-2 border-2 border-foreground bg-card ring-0"
      size="sm"
    >
      <CardHeader className="gap-0 px-3">
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
          <CardTitle
            aria-level={2}
            className="comic-title text-[22px] leading-none"
            role="heading"
          >
            Câu {currentIndex + 1}/{total}
          </CardTitle>
          <p className="font-mono text-[11px] font-extrabold tracking-[0.1em] text-muted-foreground tabular-nums">
            {formatRange(segment)}
          </p>
          {checked !== null ? (
            <span className="rounded-sm border border-foreground bg-accent px-1 text-[11px] font-extrabold tracking-normal uppercase">
              Đã kiểm tra
            </span>
          ) : revealed !== null ? (
            <span className="rounded-sm border border-foreground bg-secondary px-1 text-[11px] font-extrabold tracking-normal uppercase">
              Đã xem đáp án
            </span>
          ) : entry?.status === 'skipped' ? (
            <span className="rounded-sm border border-foreground bg-secondary px-1 text-[11px] font-extrabold tracking-normal uppercase">
              Đã bỏ qua
            </span>
          ) : null}
        </div>
      </CardHeader>

      <CardContent className="flex flex-col gap-2 px-3">
        <div className="flex items-center justify-between gap-2">
          <ToggleGroup
            aria-label="Tốc độ nghe"
            className="comic-shadow-sm gap-0.5 rounded-lg border-2 border-foreground bg-card p-0.5"
            disabled={disabled}
            onValueChange={(values) => {
              const next = DICTATION_RATES.find(
                (candidate) => String(candidate) === values[0],
              );
              if (next !== undefined) onRateChange(next);
            }}
            value={[String(rate)]}
          >
            {DICTATION_RATES.map((value) => (
              <ToggleGroupItem
                className="min-h-11 min-w-11 rounded-md px-2 text-sm font-black data-[pressed]:bg-primary data-[pressed]:text-primary-foreground"
                key={value}
                value={String(value)}
              >
                {value}x
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <Button
            className="min-h-11 px-3 text-sm"
            disabled={disabled || playing}
            onClick={onPlay}
            type="button"
            variant="outline"
          >
            <RotateCcw aria-hidden="true" className="size-4" />
            {playing ? 'Đang phát…' : hasPlayed ? 'Phát lại' : 'Nghe câu'}
          </Button>
        </div>

        <Textarea
          aria-label={`Chép câu ${currentIndex + 1}`}
          className={`w-full resize-none rounded-xl border-2 border-foreground bg-card px-3 py-2.5 text-base font-bold text-card-foreground ${answered ? 'min-h-14' : 'min-h-16'}`}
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
              <DictationResultView
                result={result}
                showCounts={checked !== null}
              />
            )}

            <div className="flex justify-end">
              <Button
                className="min-h-11 shrink-0 px-3 text-sm"
                disabled={disabled}
                onClick={onRetry}
                type="button"
                variant="outline"
              >
                <RotateCcw aria-hidden="true" className="size-4" />
                Thử lại
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-end gap-2">
            <div className="flex items-center gap-1.5">
              <Button
                className="min-h-11 px-3 text-sm"
                disabled={disabled}
                onClick={onReveal}
                type="button"
                variant="outline"
              >
                <Eye aria-hidden="true" className="size-4" />
                Xem đáp án
              </Button>
              <Button
                className="min-h-11 px-3 text-sm"
                disabled={!canCheck}
                onClick={onCheck}
                type="button"
              >
                <Check aria-hidden="true" className="size-4" />
                Kiểm tra
              </Button>
            </div>
          </div>
        )}

        <SentenceNavRow
          className="[&>button]:min-h-11"
          disabled={disabled}
          nextDisabled={!canNext}
          previousDisabled={!canPrevious}
          onNext={onNext}
          onPrevious={onPrevious}
          onSkip={onSkip}
        />
      </CardContent>
    </Card>
  );
}
