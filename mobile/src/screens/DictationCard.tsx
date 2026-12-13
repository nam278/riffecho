/**
 * Nghe chép card — mobile port of the extension's DictationCard
 * (`features/dictation/components/DictationCard.tsx`): same comic-panel
 * presentation, header/status order, rate pill and copy. Mobile deltas per
 * spec: explicit first-play tap instead of autoplay on entry (no sentence
 * autofocus), 44pt targets, no Enter shortcuts or translation line (P3).
 * The answer stays hidden until check or reveal. The checked/revealed diff
 * renders the extension's shared `components/DictationResultView` directly.
 */
import { Check, Eye, Headphones, RotateCcw } from 'lucide-react';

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
  const targetWords = dictationWordCount(segment.text);
  const canCheck = !disabled && !answered && typedWords > 0;
  const canPrevious = currentIndex > 0;
  const canNext = currentIndex < total - 1;

  return (
    <Card
      className="comic-panel gap-3 border-2 border-foreground bg-card ring-0"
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
              Câu {currentIndex + 1}/{total}
            </CardTitle>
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
      </CardHeader>

      <CardContent className="flex flex-col gap-2.5 px-3">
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
          className="min-h-20 w-full resize-none rounded-xl border-2 border-foreground bg-card px-3 py-2.5 text-base font-bold text-card-foreground"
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
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11px] leading-snug font-bold text-muted-foreground">
              {targetWords > 0
                ? `${targetWords} từ cần chép`
                : 'Câu này chưa có từ để chép.'}
            </p>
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

        {answered ? null : (
          <p className="text-[11px] leading-snug font-bold text-muted-foreground">
            Toàn bộ chữ đang ẩn cho tới khi bạn kiểm tra hoặc xem đáp án.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
