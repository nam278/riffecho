import { Check, Eye, RotateCcw, SlidersHorizontal, Square } from 'lucide-react';
import {
  useEffect,
  useId,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent,
} from 'react';

import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { DictationResultView } from '@/components/DictationResultView';
import { IDLE_CHECK_CLASS } from '@/components/idle-check';
import {
  FILLED_NEXT,
  QUIET_NAV_ROW_CLASS,
  SentenceNavRow,
} from '@/components/SentenceNavRow';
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
  /** The sentence is being played; the replay button becomes Dừng. */
  playing?: boolean;
  /** The recap is on screen, so no step is singled out. */
  summaryShown?: boolean;
  onStop?: () => void;
  onPlay: () => void;
  onRateChange: (rate: DictationRate) => void;
  onDraftChange: (draft: string) => void;
  onCheck: () => void;
  onReveal: () => void;
  onRetry: () => void;
  onPrevious: () => void;
  onNext: () => void;
  onSkip: () => void;
  /**
   * True while the field holds text and waits for a check, from the moment the
   * field has the focus until the focus leaves the card.
   */
  onTypingChange?: (typing: boolean) => void;
};

/** One of the three unanswered actions; compact so "Xem đáp án" fits 320px. */
const THIRD_ACTION = 'w-full min-w-0 px-1 text-[11px] font-black';

/**
 * Nghe chép card (v1.10, issues #48–#52). Since ticket I1 it follows the
 * mobile card: one head row (Câu n/N, time, status), no eyebrow and no frame
 * of its own, one filled button, and the text part of an answered card
 * scrolls so the actions stay on screen. The sentence and translation stay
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
  playing = false,
  summaryShown = false,
  onStop,
  onPlay,
  onRateChange,
  onDraftChange,
  onCheck,
  onReveal,
  onRetry,
  onPrevious,
  onNext,
  onSkip,
  onTypingChange,
}: DictationCardProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const optionsId = useId();
  const checkedEntry = entry?.status === 'checked' ? entry : null;
  const revealedEntry = entry?.status === 'revealed' ? entry : null;
  const answered = checkedEntry !== null || revealedEntry !== null;
  const result = checkedEntry?.result ?? revealedEntry?.result ?? null;
  const typedWords = dictationWordCount(draft);
  const canCheck = !disabled && !answered && typedWords > 0;
  // After an answer the step is Câu sau, unless the recap has taken over or
  // there is nowhere left to go.
  const nextIsStep = answered && canNext && !summaryShown && !disabled;
  // While the sentence plays, the replay button is Dừng.
  const playIcon = playing ? <Square aria-hidden="true" /> : <RotateCcw aria-hidden="true" />;
  const playLabel = playing ? 'Dừng' : 'Phát lại';
  const playAction = playing ? onStop : onPlay;
  // The panel above unfolds when typing ends, which moves the card. A press
  // on one of the card's own buttons blurs the field first, so typing lasts
  // while the focus or a press stays in the card.
  const [engaged, setEngaged] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);
  const pressingRef = useRef(false);
  // Undoes a press that has not settled yet.
  const dropPressRef = useRef<() => void>(undefined);
  useEffect(() => () => dropPressRef.current?.(), []);
  const typing = engaged && !answered && draft.trim() !== '';
  const typingRef = useRef(onTypingChange);
  typingRef.current = onTypingChange;
  useEffect(() => {
    typingRef.current?.(typing);
    return () => typingRef.current?.(false);
  }, [typing]);
  const status =
    checkedEntry !== null
      ? { text: 'Đã kiểm tra', tone: 'bg-accent text-accent-foreground' }
      : revealedEntry !== null
        ? {
            text: 'Đã xem đáp án',
            note: 'không tính điểm',
            tone: 'bg-secondary text-secondary-foreground',
          }
        : skipped
          ? { text: 'Đã bỏ qua', tone: 'bg-secondary text-secondary-foreground' }
          : null;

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
    // A held key repeats: only the press itself acts, so the check's result
    // is not skipped past.
    if (event.repeat) {
      event.preventDefault();
      return;
    }
    // An ad or a missing video: the field stays, its keys do nothing.
    if (disabled) {
      event.preventDefault();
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

  const leaveUnlessInside = (next: Node | null) => {
    if (!cardRef.current?.contains(next)) {
      setEngaged(false);
    }
  };
  const handleBlur = (event: FocusEvent) => {
    if (!pressingRef.current) {
      leaveUnlessInside(event.relatedTarget);
    }
  };
  const handlePointerDown = () => {
    dropPressRef.current?.();
    pressingRef.current = true;
    let settling: number | undefined;
    const unlisten = () => {
      window.removeEventListener('pointerup', release);
      window.removeEventListener('pointercancel', release);
    };
    const release = () => {
      unlisten();
      // Behind the click this press is about to make.
      settling = window.setTimeout(() => {
        pressingRef.current = false;
        leaveUnlessInside(document.activeElement);
      });
    };
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', release);
    dropPressRef.current = () => {
      unlisten();
      window.clearTimeout(settling);
    };
  };

  return (
    <div
      className="flex min-h-0 flex-col gap-1.5"
      onBlur={handleBlur}
      onPointerDownCapture={handlePointerDown}
      ref={cardRef}
    >
      <div
        className="flex shrink-0 items-center gap-1.5"
        data-slot="dictation-head"
      >
        <p className="comic-title text-xl leading-none whitespace-nowrap">
          Câu {currentIndex + 1}/{total}
        </p>
        <span className="min-w-0 truncate font-mono text-[11px] font-extrabold text-muted-foreground tabular-nums">
          {formatTime(startMs / 1000)}–{formatTime(endMs / 1000)}
        </span>
        {/* How far along the typed sentence is. */}
        {!answered && wordCount > 0 && typedWords > 0 ? (
          <span className="shrink-0 font-mono text-[11px] font-extrabold whitespace-nowrap tabular-nums">
            {typedWords}/{wordCount} từ
          </span>
        ) : null}
        {status !== null ? (
          <span
            className={`shrink-0 rounded-sm border border-foreground px-1 text-[11px] font-extrabold uppercase ${status.tone}`}
            title={status.note ? `${status.text} — ${status.note}.` : undefined}
          >
            {status.text}
            {status.note ? (
              <span className="sr-only"> — {status.note}</span>
            ) : null}
          </span>
        ) : null}
        {/* Tuỳ chọn mirrors the Luyện card header (owner 2026-12-13):
            speed lives in the options panel below, not inline. Beside a
            status it is the icon alone, so the row stays one row. */}
        <Button
          aria-controls={optionsId}
          aria-expanded={optionsOpen}
          aria-label={optionsOpen ? 'Đóng tuỳ chọn nghe chép' : 'Mở tuỳ chọn nghe chép'}
          className="ml-auto h-7 shrink-0 px-1.5 text-[11px] font-black tracking-[0.08em] uppercase"
          onClick={() => setOptionsOpen((open) => !open)}
          type="button"
          variant="ghost"
        >
          <SlidersHorizontal aria-hidden="true" />
          {status === null ? 'Tuỳ chọn' : null}
        </Button>
      </div>

      {/* Column-reverse opens the scroller at its end, the diff. */}
      <div
        className={
          answered
            ? 'flex min-h-14 flex-col-reverse overflow-y-auto overscroll-contain'
            : 'contents'
        }
        data-answer-scroll={answered ? '' : undefined}
      >
        <div className={answered ? 'flex shrink-0 flex-col gap-1.5' : 'contents'}>
          {/* Stays once answered: Enter and Ctrl/Cmd+Enter act from here. */}
          <Textarea
            aria-label={`Chép câu ${currentIndex + 1}`}
            className={`shrink-0 resize-none font-bold ${answered ? 'min-h-9 py-1.5' : 'min-h-16'}`}
            onChange={(event) => onDraftChange(event.target.value)}
            onFocus={() => setEngaged(true)}
            onKeyDown={handleKeyDown}
            placeholder={
              answered
                ? canNext
                  ? 'Enter để sang câu sau'
                  : ''
                : wordCount > 0
                  ? `Gõ lại cả câu bạn nghe được (${wordCount} từ)… Enter để kiểm tra`
                  : 'Gõ lại cả câu bạn nghe được… Enter để kiểm tra'
            }
            // Disabling would drop the focus, and an ad ends on its own.
            readOnly={answered || disabled}
            ref={textareaRef}
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            value={draft}
          />

          {/* Only the answer is announced: the rest of the card changes at
              every pass. It is here before the answer, so filling it is what
              a screen reader hears. */}
          <div
            aria-live="polite"
            className={answered ? 'flex flex-col gap-1.5' : 'sr-only'}
          >
            {answered ? (
              <>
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

                {checkedEntry !== null && checkedEntry.result.near > 0 ? (
                  <p className="text-[11px] leading-snug font-bold text-muted-foreground">
                    Gần đúng chỉ được tính khi ít nhất nửa câu đúng hẳn.
                  </p>
                ) : null}
              </>
            ) : null}
          </div>
        </div>
      </div>

      {answered ? (
        /* Replay shares the action row with Thử lại (owner 2026-12-13); the
           two are equal grid halves like the row below. */
        <div className="grid shrink-0 grid-cols-2 gap-1.5">
          <Button
            className="w-full font-black"
            disabled={disabled}
            onClick={playAction}
            size="sm"
            title={playing ? undefined : 'Ctrl/Cmd+Enter'}
            type="button"
            variant="outline"
          >
            {playIcon}
            {playLabel}
          </Button>
          <Button
            className="w-full font-black"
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
      ) : (
        <>
          {wordCount > 0 ? null : (
            <p className="text-[11px] leading-snug font-bold text-muted-foreground">
              Câu này chưa có từ để chép.
            </p>
          )}
          {/* Equal thirds like the Câu trước / Câu sau / Bỏ qua row below
              (owner feedback 2026-12-13). */}
          <div className="grid shrink-0 grid-cols-3 gap-1.5">
            <Button
              className={THIRD_ACTION}
              disabled={disabled}
              onClick={playAction}
              size="sm"
              title={playing ? undefined : 'Ctrl/Cmd+Enter'}
              type="button"
              variant="outline"
            >
              {playIcon}
              <span className="truncate">{playLabel}</span>
            </Button>
            <Button
              className={THIRD_ACTION}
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
              className={`${THIRD_ACTION} ${IDLE_CHECK_CLASS}`}
              disabled={!canCheck}
              onClick={handleCheck}
              size="sm"
              title="Enter để kiểm tra"
              type="button"
              variant={canCheck ? 'default' : 'outline'}
            >
              <Check aria-hidden="true" />
              <span className="truncate">Kiểm tra</span>
            </Button>
          </div>
        </>
      )}

      <SentenceNavRow
        className={`shrink-0 ${QUIET_NAV_ROW_CLASS} ${nextIsStep ? FILLED_NEXT : ''}`}
        disabled={disabled}
        nextDisabled={!canNext}
        onNext={onNext}
        onPrevious={onPrevious}
        onSkip={onSkip}
        previousDisabled={!canPrevious}
      />

      {/* Tuỳ chọn mirrors the Luyện card: the rate segmented control
          (full-width, like LoopBar's options row) lives here instead
          of spending a row above the textarea. */}
      {optionsOpen ? (
        <div
          className="shrink-0 space-y-2 border-t-2 border-dashed border-foreground/25 pt-2"
          id={optionsId}
        >
          <p className="text-[11px] font-black tracking-[0.08em] uppercase">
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
          <p className="text-[11px] leading-snug font-bold text-muted-foreground">
            Enter: kiểm tra, rồi sang câu sau. Ctrl/Cmd+Enter: nghe lại. Câu
            mới tự phát một lượt; chữ và bản dịch ẩn tới khi bạn kiểm tra hoặc
            xem đáp án.
          </p>
        </div>
      ) : null}
    </div>
  );
}
