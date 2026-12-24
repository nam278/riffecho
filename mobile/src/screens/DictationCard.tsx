/**
 * Nghe chép card — mobile port of the extension's DictationCard
 * (`features/dictation/components/DictationCard.tsx`): comic-panel
 * presentation, options-panel rate control and copy. Mobile deltas per spec: explicit
 * first-play tap instead of autoplay on entry (no sentence autofocus),
 * 44pt targets, Enter only checks (none of the extension's other Enter
 * shortcuts), no translation line (P3), and a
 * compact one-row header (title + time range + status chip; no eyebrow
 * or decorative icon) + shorter textarea once answered (layout review).
 * Speed lives in the Tuỳ chọn panel and replay shares the action row
 * (with Thử lại once answered), mirroring the Luyện card (owner 2026-12-13).
 * The answer stays hidden until check or reveal. The checked/revealed diff
 * renders the extension's shared `components/DictationResultView` directly.
 */
import {
  Check,
  Eye,
  LoaderCircle,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Square,
} from 'lucide-react';
import { useId, useRef, useState, type KeyboardEvent } from 'react';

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

import { FILLED_NEXT, QUIET_NAV_ROW } from '@/screens/nav-row';
import { useKeyboardReveal } from '@/state/use-keyboard-reveal';

type DictationCardProps = {
  segment: Segment;
  currentIndex: number;
  total: number;
  rate: DictationRate;
  draft: string;
  entry: DictationEntry | null;
  disabled: boolean;
  playing: boolean;
  /** The pass is running but the video has not moved yet. */
  loading?: boolean;
  /** This video cannot play here. */
  soundDisabled?: boolean;
  hasPlayed: boolean;
  /** The end-of-queue summary is showing: its action is the next step. */
  summaryShown?: boolean;
  /** Another sentence is still unanswered: Câu sau can leave the last one. */
  gapElsewhere?: boolean;
  onPlay: () => void;
  /** Dừng, which the play button becomes during a pass. */
  onStop: () => void;
  onRateChange: (rate: DictationRate) => void;
  onDraftChange: (text: string) => void;
  onCheck: () => void;
  onReveal: () => void;
  onRetry: () => void;
  onPrevious: () => void;
  onNext: () => void;
  onSkip: () => void;
  /**
   * Sentence explanation (#236): offered only once the sentence is
   * answered (checked/revealed) so it can never leak the hidden
   * answer; the trigger element is handed back for focus return.
   */
  onExplainSentence?: (trigger: HTMLElement) => void;
};

/** One of the three unanswered actions; compact so "Xem đáp án" fits 360px. */
const THIRD_ACTION =
  'min-h-11 min-w-0 gap-1 px-0 text-[13px] font-bold min-[375px]:text-sm';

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
  loading = false,
  soundDisabled = false,
  hasPlayed,
  summaryShown = false,
  gapElsewhere = false,
  onPlay,
  onStop,
  onRateChange,
  onDraftChange,
  onCheck,
  onReveal,
  onRetry,
  onPrevious,
  onNext,
  onSkip,
  onExplainSentence,
}: DictationCardProps) {
  const checked = entry?.status === 'checked' ? entry : null;
  const revealed = entry?.status === 'revealed' ? entry : null;
  const answered = checked !== null || revealed !== null;
  const result: DictationResult | null =
    checked?.result ?? revealed?.result ?? null;
  const typedWords = dictationWordCount(draft);
  const canCheck = !disabled && !answered && typedWords > 0;
  const canPrevious = currentIndex > 0;
  const canNext = currentIndex < total - 1 || gapElsewhere;
  const [optionsOpen, setOptionsOpen] = useState(false);
  const optionsId = useId();
  // One filled button: Nghe câu until this sentence was heard or something is
  // typed, then Kiểm tra, then (once answered) Câu sau in the row below.
  const checkIsStep = (hasPlayed || typedWords > 0) && !summaryShown;
  const busyLoading = playing && loading;
  const PlayIcon = busyLoading
    ? LoaderCircle
    : playing
      ? Square
      : hasPlayed
        ? RotateCcw
        : Play;
  const playIconMotion = busyLoading
    ? 'animate-spin motion-reduce:animate-none'
    : '';
  const playLabel = busyLoading
    ? 'Đang tải…'
    : playing
      ? 'Dừng'
      : hasPlayed
        ? 'Phát lại'
        : 'Nghe câu';
  const playAction = playing ? onStop : onPlay;
  const playDisabled = (disabled || soundDisabled) && !playing;
  const nextIsStep = answered && !summaryShown && canNext && !disabled;
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  const actionsRef = useRef<HTMLDivElement>(null);
  useKeyboardReveal(fieldRef, actionsRef, draft);
  // A dictation answer is one sentence: Enter checks it and never adds a line.
  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    // An IME composition Enter confirms a candidate. `keyCode` 229 covers
    // keyboards that only report it that way.
    if (
      event.key !== 'Enter' ||
      event.nativeEvent.isComposing ||
      event.keyCode === 229
    ) {
      return;
    }
    event.preventDefault();
    if (event.repeat || !canCheck) return;
    onCheck();
    event.currentTarget.blur();
  };

  return (
    <Card
      className="comic-panel gap-2 border-2 border-foreground bg-card pt-1 ring-0"
      size="sm"
    >
      <CardHeader className="gap-0 px-3">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <CardTitle
            aria-level={2}
            className="comic-title text-[22px] leading-none"
            role="heading"
          >
            Câu {currentIndex + 1}/{total}
          </CardTitle>
          {/* min-h keeps the title off the card edge when the answered header
              wraps (on the title itself it would detach the skin underline). */}
          <p className="flex min-h-8 items-center font-mono text-[11px] font-extrabold tracking-[0.1em] text-muted-foreground tabular-nums">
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
          {answered && onExplainSentence ? (
            <Button
              aria-label="Giải thích câu này"
              className="ml-auto min-h-11 shrink-0 px-2 text-[10px] font-black tracking-[0.08em] uppercase"
              onClick={(event) => onExplainSentence(event.currentTarget)}
              type="button"
              variant="ghost"
            >
              <Sparkles aria-hidden="true" className="size-4" />
              Giải thích
            </Button>
          ) : null}
          {/* Tuỳ chọn mirrors the Luyện card header (owner 2026-12-13):
              speed lives in the options panel below, not inline. */}
          <Button
            aria-controls={optionsId}
            aria-expanded={optionsOpen}
            aria-label={optionsOpen ? 'Đóng tuỳ chọn nghe chép' : 'Mở tuỳ chọn nghe chép'}
            className={`${answered && onExplainSentence ? '' : 'ml-auto '}min-h-11 shrink-0 px-2 text-[10px] font-black tracking-[0.08em] uppercase`}
            onClick={() => setOptionsOpen((open) => !open)}
            type="button"
            variant="ghost"
          >
            <SlidersHorizontal aria-hidden="true" className="size-4" />
            Tuỳ chọn
          </Button>
        </div>
      </CardHeader>

      <CardContent className="flex flex-col gap-2 px-3">
        <Textarea
          aria-label={`Chép câu ${currentIndex + 1}`}
          className={`w-full resize-none rounded-xl border-2 border-foreground bg-card px-3 py-2.5 text-base font-bold text-card-foreground ${answered ? 'min-h-14' : 'min-h-16'}`}
          disabled={disabled}
          enterKeyHint="done"
          onChange={(event) => onDraftChange(event.target.value)}
          onKeyDown={handleKeyDown}
          ref={fieldRef}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          placeholder="Gõ lại cả câu bạn nghe được…"
          readOnly={answered}
          value={draft}
        />

        {answered ? (
          <div aria-live="polite" className="flex flex-col gap-2">
            {result === null ? (
              <div className="rounded-lg border-2 border-foreground bg-muted/40 p-2">
                <p
                  className="text-base leading-relaxed font-bold"
                  data-lookup-text=""
                >
                  {segment.text}
                </p>
              </div>
            ) : (
              // No wrapper marker: DictationResultView marks only the
              // WordDiff block itself, so the VI counts/labels around it
              // never trigger tap lookup (#210 review).
              <DictationResultView
                result={result}
                showCounts={checked !== null}
              />
            )}

            {/* Replay shares the action row with Thử lại (owner
                2026-12-13) instead of spending the card bottom; the two
                buttons are equal grid halves like the Câu trước / Câu
                sau / Bỏ qua row below (owner feedback 2026-12-13). */}
            <div className="grid grid-cols-2 gap-1.5">
              <Button
                className="min-h-11 min-w-0 px-3 text-sm font-bold"
                aria-busy={busyLoading || undefined}
                disabled={playDisabled}
                onClick={playAction}
                type="button"
                variant="outline"
              >
                <PlayIcon
                  aria-hidden="true"
                  className={`size-4 shrink-0 ${playIconMotion}`}
                />
                <span className="truncate">{playLabel}</span>
              </Button>
              <Button
                className="min-h-11 min-w-0 px-3 text-sm font-bold"
                disabled={disabled}
                onClick={onRetry}
                type="button"
                variant="outline"
              >
                <RotateCcw aria-hidden="true" className="size-4 shrink-0" />
                <span className="truncate">Thử lại</span>
              </Button>
            </div>
          </div>
        ) : (
          <div className="grid scroll-mb-2 grid-cols-3 gap-1.5" ref={actionsRef}>
            {/* Equal thirds like the Câu trước / Câu sau / Bỏ qua row below
                (owner feedback 2026-12-13): the natural-width Xem đáp án
                button used to stretch this row out of balance. */}
            <Button
              className={THIRD_ACTION}
              aria-busy={busyLoading || undefined}
                disabled={playDisabled}
              onClick={playAction}
              type="button"
              variant={
                playing || checkIsStep || summaryShown ? 'outline' : 'default'
              }
            >
              <PlayIcon
                aria-hidden="true"
                className={`size-3.5 shrink-0 ${playIconMotion}`}
              />
              <span className="truncate">{playLabel}</span>
            </Button>
            <Button
              className={THIRD_ACTION}
              disabled={disabled}
              onClick={onReveal}
              type="button"
              variant="outline"
            >
              <Eye aria-hidden="true" className="size-3.5 shrink-0" />
              <span className="truncate">Xem đáp án</span>
            </Button>
            <Button
              className={THIRD_ACTION}
              disabled={!canCheck}
              onClick={onCheck}
              type="button"
              variant={checkIsStep ? 'default' : 'outline'}
            >
              <Check aria-hidden="true" className="size-3.5 shrink-0" />
              <span className="truncate">Kiểm tra</span>
            </Button>
          </div>
        )}

        <SentenceNavRow
          className={
            nextIsStep ? `${QUIET_NAV_ROW} ${FILLED_NEXT}` : QUIET_NAV_ROW
          }
          disabled={disabled}
          nextDisabled={!canNext}
          previousDisabled={!canPrevious}
          onNext={onNext}
          onPrevious={onPrevious}
          onSkip={onSkip}
        />

        {/* Tuỳ chọn mirrors the Luyện card: the rate segmented control
            (full-width, like DrillCard's options row) lives here instead
            of spending a row above the textarea. */}
        {optionsOpen ? (
          <div
            className="space-y-2 border-t-2 border-dashed border-foreground/25 pt-2"
            id={optionsId}
          >
            <p className="text-[10px] font-black tracking-[0.08em] uppercase">
              Tốc độ nghe
            </p>
            <ToggleGroup
              aria-label="Tốc độ nghe"
              className="comic-shadow-sm mt-1 w-full gap-0.5 rounded-lg border-2 border-foreground bg-card p-0.5"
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
                  className="min-h-11 flex-1 rounded-md px-2 text-sm font-black data-[pressed]:bg-primary data-[pressed]:text-primary-foreground"
                  key={value}
                  value={String(value)}
                >
                  {value}x
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
