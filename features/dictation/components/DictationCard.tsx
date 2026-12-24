import { Check, Eye, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { DictationResultView } from '@/components/DictationResultView';
import { SentenceNavRow } from '@/components/SentenceNavRow';
import {
  DICTATION_RATES,
  dictationWordCount,
  isDictationRate,
  type DictationEntry,
  type DictationRate,
} from '@/lib/dictation';
import { formatTime } from '@/lib/format';

type DictationCardProps = {
  currentIndex: number;
  total: number;
  startMs: number;
  endMs: number;
  rate: DictationRate;
  skipped: boolean;
  disabled: boolean;
  canPrevious: boolean;
  canNext: boolean;
  draft: string;
  entry: DictationEntry | null;
  wordCount: number;
  /** The original sentence; only rendered once the answer is checked/revealed. */
  sentence: string;
  /** Vietnamese translation of the exposed sentence, when available. */
  translation: string | null;
  /** True while the exposed sentence's translation is in flight. */
  translating: boolean;
  onPlay: () => void;
  onRateChange: (rate: DictationRate) => void;
  onDraftChange: (draft: string) => void;
  onCheck: () => void;
  onReveal: () => void;
  onRetry: () => void;
  onPrevious: () => void;
  onNext: () => void;
  onSkip: () => void;
};

/**
 * Nghe chép card (v1.10, issues #48–#52). The sentence and translation stay
 * hidden until the learner checks or reveals the answer. Checking shows the
 * original sentence with an inline per-word diff and accuracy; Xem đáp án shows
 * the same diff without counting it and locks checking until Thử lại. Settings
 * → Thiết lập chung owns the global edge-extras tolerance; ignored edge extras
 * render in a muted, non-error line. Only the answer area carries lookup hooks
 * once it is exposed. Rate + replay mirror the Luyện card (owner 2026-12-13):
 * speed lives in the Tuỳ chọn panel and replay shares the action row (with
 * Thử lại once answered) instead of spending a row above the textarea.
 */
export function DictationCard({
  currentIndex,
  total,
  startMs,
  endMs,
  rate,
  skipped,
  disabled,
  canPrevious,
  canNext,
  draft,
  entry,
  wordCount,
  sentence,
  translation,
  translating,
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
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const optionsId = useId();
  const checkedEntry = entry?.status === 'checked' ? entry : null;
  const revealedEntry = entry?.status === 'revealed' ? entry : null;
  const answered = checkedEntry !== null || revealedEntry !== null;
  const result = checkedEntry?.result ?? revealedEntry?.result ?? null;
  const canCheck = !disabled && !answered && dictationWordCount(draft) > 0;

  // Entering another sentence (row click, Câu sau, Bỏ qua or restart) returns
  // the learner to the input without a click; Thử lại and the action buttons
  // focus explicitly. `disabled` is only read here so an ad ending cannot
  // steal focus from a dialog.
  useEffect(() => {
    if (disabled) {
      return;
    }
    textareaRef.current?.focus({ preventScroll: true });
  }, [currentIndex]);

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== 'Enter') {
      return;
    }
    // An IME composition Enter confirms a candidate; it must never check or
    // replay mid-word. `keyCode` 229 covers browsers still reporting it.
    if (event.nativeEvent.isComposing || event.keyCode === 229) {
      return;
    }
    // Ctrl/Cmd+Enter replays without leaving the input, answered or not.
    if (event.ctrlKey || event.metaKey) {
      event.preventDefault();
      onPlay();
      return;
    }
    if (answered) {
      // Enter after a check/reveal moves on when there is a next sentence.
      if (canNext) {
        event.preventDefault();
        onNext();
      }
      return;
    }
    // Enter checks; empty input stays a no-op and never marks the sentence.
    event.preventDefault();
    if (canCheck) {
      onCheck();
    }
  };

  const focusInput = () => {
    textareaRef.current?.focus({ preventScroll: true });
  };

  const handleCheck = () => {
    onCheck();
    // Keep Enter (advance) and Ctrl/Cmd+Enter (replay) working after a click.
    focusInput();
  };

  const handleReveal = () => {
    onReveal();
    focusInput();
  };

  const handleRetry = () => {
    onRetry();
    // The textarea becomes editable again; keep the learner typing immediately.
    focusInput();
  };

  return (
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
              Câu {currentIndex + 1}/{total}
            </CardTitle>
            <p className="mt-1 font-mono text-[11px] font-extrabold tracking-[0.1em] text-muted-foreground">
              {formatTime(startMs / 1000)}–{formatTime(endMs / 1000)}
            </p>
          </div>
          {/* Tuỳ chọn mirrors the Luyện card header (owner 2026-12-13):
              speed lives in the options panel below, not inline. */}
          <Button
            aria-controls={optionsId}
            aria-expanded={optionsOpen}
            aria-label={optionsOpen ? 'Đóng tuỳ chọn nghe chép' : 'Mở tuỳ chọn nghe chép'}
            className="ml-auto h-7 shrink-0 px-1.5 text-[10px] font-black tracking-[0.08em] uppercase"
            onClick={() => setOptionsOpen((open) => !open)}
            type="button"
            variant="ghost"
          >
            <SlidersHorizontal aria-hidden="true" />
            Tuỳ chọn
          </Button>
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] font-extrabold tracking-[0.1em] uppercase">
          {checkedEntry !== null ? (
            <span className="rounded-sm border border-foreground bg-accent px-1 tracking-normal">
              Đã kiểm tra
            </span>
          ) : revealedEntry !== null ? (
            <span className="rounded-sm border border-foreground bg-secondary px-1 tracking-normal">
              Đã xem đáp án
            </span>
          ) : skipped ? (
            <span className="rounded-sm border border-foreground bg-secondary px-1 tracking-normal">
              Đã bỏ qua
            </span>
          ) : null}
          {answered ? null : (
            <span className="text-muted-foreground">Tự phát một lượt</span>
          )}
        </div>
      </CardHeader>

      <CardContent className="flex flex-col gap-2.5">
        <Textarea
          aria-label={`Chép câu ${currentIndex + 1}`}
          className="min-h-20 resize-none font-bold"
          disabled={disabled}
          onChange={(event) => onDraftChange(event.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Gõ lại cả câu bạn nghe được…"
          readOnly={answered}
          ref={textareaRef}
          value={draft}
        />

        {answered ? (
          <div className="flex flex-col gap-2">
            {result === null ? (
              <div className="rounded-lg border-2 border-foreground bg-muted/40 p-2">
                <p
                  className="text-base leading-relaxed font-bold"
                  data-lookup-scope=""
                  data-lookup-text=""
                >
                  {sentence}
                </p>
              </div>
            ) : (
              <DictationResultView
                result={result}
                showCounts={checkedEntry !== null}
              />
            )}

            {revealedEntry !== null ? (
              <p className="text-[11px] leading-snug font-bold text-muted-foreground">
                Đã xem đáp án — không tính điểm.
              </p>
            ) : null}

            {translation !== null ? (
              <p
                className="text-[13px] leading-snug font-bold text-muted-foreground select-none"
                lang="vi"
              >
                {translation}
              </p>
            ) : translating ? (
              <p
                className="text-[11px] font-bold text-muted-foreground italic select-none"
                lang="vi"
              >
                Đang dịch…
              </p>
            ) : null}

            <p className="text-[11px] leading-snug font-bold text-muted-foreground">
              {checkedEntry !== null
                ? 'Gần đúng chỉ được tính khi ít nhất nửa câu đúng hẳn.'
                : 'Thử lại để chép lại câu này từ đầu.'}
            </p>
            {/* Replay shares the action row with Thử lại (owner
                2026-12-13) instead of spending the card bottom; the two
                buttons are equal grid halves like the Câu trước / Câu
                sau / Bỏ qua row below (owner feedback 2026-12-13). */}
            <div className="grid grid-cols-2 gap-1.5">
              <Button
                className="w-full"
                disabled={disabled}
                onClick={onPlay}
                size="sm"
                type="button"
                variant="outline"
              >
                <RotateCcw aria-hidden="true" />
                Phát lại
              </Button>
              <Button
                className="w-full"
                disabled={disabled}
                onClick={handleRetry}
                size="sm"
                type="button"
                variant="outline"
              >
                <RotateCcw aria-hidden="true" />
                Thử lại
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-1.5">
            <p className="text-[11px] leading-snug font-bold text-muted-foreground">
              {wordCount > 0
                ? `${wordCount} từ cần chép · Enter để kiểm tra`
                : 'Câu này chưa có từ để chép.'}
            </p>
            {/* Equal thirds like the Câu trước / Câu sau / Bỏ qua row below
                (owner feedback 2026-12-13); nav-row sizing keeps the labels
                inside a narrow panel instead of clustering at the right. */}
            <div className="grid grid-cols-3 gap-1.5">
              <Button
                className="w-full min-w-0 px-1 text-[11px] font-black"
                disabled={disabled}
                onClick={onPlay}
                size="sm"
                type="button"
                variant="outline"
              >
                <RotateCcw aria-hidden="true" />
                <span className="truncate">Phát lại</span>
              </Button>
              <Button
                className="w-full min-w-0 px-1 text-[11px] font-black"
                disabled={disabled}
                onClick={handleReveal}
                size="sm"
                type="button"
                variant="outline"
              >
                <Eye aria-hidden="true" />
                <span className="truncate">Xem đáp án</span>
              </Button>
              <Button
                className="w-full min-w-0 px-1 text-[11px] font-black"
                disabled={!canCheck}
                onClick={handleCheck}
                size="sm"
                type="button"
              >
                <Check aria-hidden="true" />
                <span className="truncate">Kiểm tra</span>
              </Button>
            </div>
          </div>
        )}

        <SentenceNavRow
          disabled={disabled}
          nextDisabled={!canNext}
          onNext={onNext}
          onPrevious={onPrevious}
          onSkip={onSkip}
          previousDisabled={!canPrevious}
        />

        {answered ? null : (
          <p className="text-[11px] leading-snug font-bold text-muted-foreground">
            Toàn bộ chữ và bản dịch đang được ẩn cho tới khi bạn kiểm tra hoặc
            xem đáp án. Ctrl/Cmd+Enter để nghe lại.
          </p>
        )}

        {/* Tuỳ chọn mirrors the Luyện card: the rate segmented control
            (full-width, like LoopBar's options row) lives here instead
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
              className="comic-shadow-sm flex w-full gap-0.5 rounded-lg border-2 border-foreground bg-card p-0.5"
              disabled={disabled}
              onValueChange={(values) => {
                const next = Number(values[0]);
                if (isDictationRate(next)) {
                  onRateChange(next);
                }
              }}
              value={[String(rate)]}
            >
              {DICTATION_RATES.map((value) => (
                <ToggleGroupItem
                  className="h-7 flex-1 px-2 text-[11px] font-black data-[pressed]:bg-primary data-[pressed]:text-primary-foreground"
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
