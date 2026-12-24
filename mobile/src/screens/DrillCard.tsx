/**
 * Luyện one-sentence card — mobile port of the extension's
 * `GuidedDrillCard` + `LiveTranscriptPanel` (spec §6.5, parity rule): same
 * header/status order, action state machine and copy. Mobile deltas per
 * spec: 44pt targets, waveform + elapsed/limit timer instead of the
 * extension auto-stop progress bar (same shared cap), a first-run mic
 * explanation sheet, and the engine badge. The take
 * and transcript live in memory for the current sentence only. A manual
 * A/B range (#175) reuses the card with the extension `A/B thủ công`
 * context label, no sentence text/nav row, and a header shortcut back to
 * the A/B panel; Kiểm tra stays disabled there (no target text). The mic
 * sheet opens on the first Ghi âm, never on arrival; once a take is
 * checked the action rows stay pinned and only the text above scrolls.
 */
import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react';
import {
  Check,
  Mic,
  Play,
  RotateCcw,
  Scissors,
  SlidersHorizontal,
  Sparkles,
  Square,
  Volume2,
} from 'lucide-react';

import { DictationResultView } from '@riff/components/DictationResultView';
import { SentenceNavRow } from '@riff/components/SentenceNavRow';
import { Badge } from '@riff/components/ui/badge';
import { Button } from '@riff/components/ui/button';
import {
  ToggleGroup,
  ToggleGroupItem,
} from '@riff/components/ui/toggle-group';
import { useBackDismiss } from '@/app/use-back';
import type { DictationResult } from '@riff/lib/dictation';
import {
  drillCardStatus,
  drillContextLabel,
  drillRangeSummary,
  liveTranscriptDisclosure,
} from '@riff/lib/drill-card';
import { formatTime } from '@riff/lib/format';
import type {
  LiveTranscriptEngine,
  LiveTranscriptStatus,
} from '@riff/lib/live-transcribe';
import type { Segment } from '@riff/lib/messages';
import type { MicPermissionState, RecorderStage } from '@riff/lib/recorder';

import { LiveTranscriptPanel } from '@/screens/LiveTranscriptPanel';
import { TOUCH_NAV_ROW } from '@/screens/nav-row';
import { PassButton } from '@/screens/PassButton';
import type { DrillCheckGate } from '@/state/drill-check';
import type { RecorderMeterStore } from '@/state/recorder-meter';
import {
  toRecorderError,
  type RecorderUiErrorKind,
  type RecorderUiStage,
} from '@/state/use-recorder';

/** Luyện sample rates: the extension LoopBar range (0.5–2) as chips. */
const LUYEN_RATES = [0.5, 0.75, 1, 1.25, 1.5, 2] as const;

// The disclosure must follow the actual engine (lib copy branches on it):
// on-device keeps audio on the machine, Gemini streams it to Google —
// showing the on-device sentence while Ưu tiên AI is on would be a
// privacy lie. Mobile only swaps lib's "Chrome" for "hệ thống".
function disclosureFor(engine: LiveTranscriptEngine): string {
  return liveTranscriptDisclosure(engine).replace(
    'để Chrome nhận dạng',
    'để hệ thống nhận dạng giọng nói',
  );
}

// Before the engine probe settles the chosen engine is not known yet
// (state defaults to on-device), so the sheet must not claim either
// routing — use a neutral sentence until `live.ready`.
const ENGINE_PENDING_DISCLOSURE =
  'Khi ghi, RiffEcho dùng âm thanh để hiện chữ Máy nghe; RiffEcho không lưu âm thanh hay bản chép.';

export type DrillCardLiveView = {
  ready: boolean;
  supported: boolean;
  status: LiveTranscriptStatus;
  interim: string;
  text: string;
  error: string | null;
  engine: LiveTranscriptEngine;
};

export type DrillCardProps = {
  segment: Segment;
  currentIndex: number;
  total: number;
  /** The player is not there yet: nothing to play or record against. */
  disabled?: boolean;
  recorderStage: RecorderUiStage;
  permission: MicPermissionState;
  errorKind: RecorderUiErrorKind | null;
  meter: RecorderMeterStore;
  /** Auto-stop cap of the take; the timer counts up to it (extension parity). */
  autoStopMs: number;
  hasTake: boolean;
  takePlaying: boolean;
  /** Last take-playback failure copy (extension parity); null when fine. */
  takePlaybackError: string | null;
  samplePlaying: boolean;
  /** The sample pass is running but the video has not moved yet. */
  sampleLoading?: boolean;
  /** This video cannot play here. */
  soundDisabled?: boolean;
  live: DrillCardLiveView;
  checkGate: DrillCheckGate;
  checkResult: DictationResult | null;
  /** Sample rate 0.5–2 (extension LoopBar range; not Nghe chép rates). */
  rate: number;
  onRateChange: (rate: number) => void;
  onPlaySample: () => void;
  onStopPlayback: () => void;
  onRecord: () => void;
  onStopRecord: () => void;
  onToggleTakePlayback: () => void;
  onRetry: () => void;
  onCheck: () => void;
  onPrevious: () => void;
  onNext: () => void;
  onSkip: () => void;
  /** Range origin for the context badge; defaults to a captioned segment. */
  rangeSource?: 'segment' | 'manual';
  /** Manual ranges only: reopen the A/B panel from the card header. */
  onEditManualRange?: () => void;
  /**
   * Sentence explanation (#236): when provided, a ghost button in
   * the card header offers the one-shot AI explanation for this
   * sentence. The trigger element is handed back for focus return.
   */
  onExplainSentence?: (trigger: HTMLElement) => void;
};

function toLibStage(
  stage: RecorderUiStage,
  permission: MicPermissionState,
): RecorderStage {
  switch (stage) {
    case 'requesting':
      return permission === 'granted' ? 'waiting-pause' : 'permission';
    case 'recording':
      return 'recording';
    default:
      return 'idle';
  }
}

/** Waveform and timer: the only part that re-renders while a take runs. */
function RecordingMeter({
  meter,
  autoStopMs,
}: {
  meter: RecorderMeterStore;
  autoStopMs: number;
}) {
  const { bars, elapsedMs } = useSyncExternalStore(meter.subscribe, meter.get);

  return (
    <div className="mt-1.5 flex items-center gap-2">
      <div
        aria-hidden="true"
        className="flex h-10 min-w-0 flex-1 items-end gap-[3px]"
      >
        {bars.map((level, index) => (
          <span
            className="w-1.5 rounded-sm bg-primary"
            key={index}
            style={{ height: `${Math.max(12, level * 100)}%` }}
          />
        ))}
      </div>
      <span className="shrink-0 font-mono text-[11px] font-bold tabular-nums">
        {formatTime(elapsedMs / 1000)} / {formatTime(autoStopMs / 1000)}
      </span>
    </div>
  );
}

export function DrillCard(props: DrillCardProps) {
  const {
    segment,
    currentIndex,
    total,
    recorderStage,
    permission,
    errorKind,
    meter,
    autoStopMs,
    hasTake,
    takePlaying,
    takePlaybackError,
    samplePlaying,
    live,
    checkGate,
    checkResult,
    rate,
    onRateChange,
    onPlaySample,
    onStopPlayback,
    onRecord,
    onStopRecord,
    onToggleTakePlayback,
    onRetry,
    onCheck,
    onPrevious,
    onNext,
    onSkip,
    rangeSource = 'segment',
    onEditManualRange,
    onExplainSentence,
    disabled = false,
    sampleLoading = false,
    soundDisabled = false,
  } = props;
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  // Focus targets are found through the card node: React 18 drops `ref` on
  // the shared Button (a plain function component).
  const cardRef = useRef<HTMLElement>(null);
  const statusId = useId();
  const optionsId = useId();
  const sheetTitleId = useId();

  const capturing = recorderStage === 'requesting' || recorderStage === 'recording';
  const activePlaying = samplePlaying || takePlaying;
  const busy = capturing || disabled;
  const checked = checkResult !== null;
  const canPrevious = currentIndex > 0;
  const canNext = currentIndex < total - 1;
  const showLive =
    live.ready &&
    live.supported &&
    (live.status !== 'idle' || hasTake || capturing);
  // 'unknown' (probe pending, or the probe itself failed) must explain
  // too: recording from there would fire an unexplained OS prompt.
  const micUnexplained = permission === 'prompt' || permission === 'unknown';
  // A recording that started answers the sheet: it must not come back.
  if (sheetOpen && recorderStage !== 'idle') setSheetOpen(false);
  const showSheet =
    sheetOpen &&
    !disabled &&
    micUnexplained &&
    recorderStage === 'idle' &&
    !hasTake;

  useBackDismiss(showSheet, () => setSheetOpen(false));

  // Mic sheet focus management: focus lands on "Để sau" when it opens,
  // Esc dismisses, and closing returns focus to the Ghi âm button — or to
  // the Dừng/Huỷ button when closing because recording just started (the
  // Ghi âm button is unmounted in the capturing branch).
  useEffect(() => {
    if (!showSheet) return;
    const card = cardRef.current;
    const target = (name: 'later' | 'record' | 'stop') =>
      card?.querySelector<HTMLButtonElement>(`[data-drill-focus='${name}']`);
    target('later')?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSheetOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      (target('stop') ?? target('record'))?.focus();
    };
  }, [showSheet]);

  const handleRecordPress = () => {
    // First run: Ghi âm explains before the OS asks.
    if (micUnexplained && !hasTake && recorderStage === 'idle') {
      setSheetOpen(true);
      return;
    }
    onRecord();
  };

  const status = drillCardStatus({
    hasRange: true,
    hasTake,
    checked,
    canCheck: checkGate.canCheck,
    nextAvailable: canNext,
    recorderStage: toLibStage(recorderStage, permission),
    recorderError:
      recorderStage === 'error' && errorKind !== null
        ? toRecorderError(errorKind)
        : null,
    micBlocked: permission === 'denied',
    samplePlaying,
    playbackStage: takePlaying ? 'take' : 'idle',
    playbackError: takePlaybackError,
    disabledReason: null,
    manualDisabled: false,
  });
  const statusTone =
    errorKind !== null || permission === 'denied' || takePlaybackError !== null
      ? 'text-destructive'
      : 'text-muted-foreground';
  // Compact mobile card (layout review): idle guidance sentences are
  // dropped; the status line only narrates live stages and problems.
  const showStatus =
    errorKind !== null ||
    permission === 'denied' ||
    takePlaybackError !== null ||
    capturing ||
    activePlaying;
  // While audio only plays, the Dừng button already says so: the line is for
  // screen readers, so the card keeps its height.
  const statusHidden =
    errorKind === null &&
    permission !== 'denied' &&
    takePlaybackError === null &&
    !capturing;

  const busyLoading = samplePlaying && sampleLoading;
  // Two or three buttons beside the range do not fit 360px with their words.
  const tightHeader =
    onExplainSentence !== undefined || onEditManualRange !== undefined;
  const headerButton = tightHeader
    ? 'size-11 shrink-0'
    : 'min-h-11 shrink-0 px-2 text-[10px] font-black tracking-[0.08em] uppercase';
  const headerSize = tightHeader ? 'icon' : 'default';
  // Once checked, the diff is the tall part: it scrolls, the actions do not.
  const reviewed = hasTake && checked && !capturing;
  const stopButton = (
    <PassButton
      aria-label={busyLoading ? 'Đang tải… Chạm để dừng' : 'Dừng phát'}
      className="min-h-11 w-full px-3 text-sm font-bold"
      filled
      icon={Square}
      label="Dừng"
      loading={busyLoading}
      onClick={onStopPlayback}
      variant="destructive"
    />
  );

  // With a take, only this row turns into Dừng: the diff and the actions
  // under it stay where they are while the audio plays.
  const playbackActions = activePlaying ? (
    stopButton
  ) : (
    <div className="grid grid-cols-2 gap-1.5">
      <Button
        aria-label="Nghe mẫu"
        className="min-h-11 min-w-0 px-3 text-sm font-bold"
        disabled={busy || soundDisabled}
        onClick={onPlaySample}
        type="button"
        variant="outline"
      >
        <Play aria-hidden="true" className="size-4 fill-current" />
        Nghe mẫu
      </Button>
      <Button
        aria-label="Nghe giọng mình"
        className="min-h-11 min-w-0 px-3 text-sm font-bold"
        disabled={busy || !hasTake}
        onClick={onToggleTakePlayback}
        type="button"
        variant="outline"
      >
        <Volume2 aria-hidden="true" className="size-4" />
        Nghe giọng mình
      </Button>
    </div>
  );

  const retryAction = (
    <Button
      aria-label="Thử lại — ghi đè bản ghi hiện tại"
      className="min-h-11 w-full px-3 text-sm font-bold"
      disabled={busy}
      onClick={onRetry}
      type="button"
      // Before the check it is the side step, so Kiểm tra stays the one fill.
      variant={checked ? 'secondary' : 'outline'}
    >
      <RotateCcw aria-hidden="true" className="size-4" />
      Thử lại
    </Button>
  );

  let recordActions: React.ReactNode;
  if (capturing) {
    recordActions = (
      <div className="mt-2">
        <Button
          aria-label={
            recorderStage === 'recording'
              ? 'Dừng ghi âm bản nói'
              : 'Huỷ bản ghi đang chuẩn bị'
          }
          className="min-h-11 w-full px-3 text-sm font-bold"
          data-drill-focus="stop"
          onClick={onStopRecord}
          type="button"
          variant="destructive"
        >
          <Square aria-hidden="true" className="size-4 fill-current" />
          {recorderStage === 'recording' ? 'Dừng' : 'Huỷ'}
        </Button>
        {recorderStage === 'recording' ? (
          <RecordingMeter autoStopMs={autoStopMs} meter={meter} />
        ) : null}
      </div>
    );
  } else if (reviewed) {
    recordActions = (
      <div className="mt-2 flex flex-col gap-1.5">
        {playbackActions}
        {retryAction}
      </div>
    );
  } else if (hasTake) {
    recordActions = (
      <div className="mt-2 flex flex-col gap-1.5">
        {playbackActions}
        <div className="grid grid-cols-2 gap-1.5">
          {retryAction}
          <Button
            aria-describedby={statusId}
            aria-label="Kiểm tra — so chữ Máy nghe với câu đích"
            className="min-h-11 px-3 text-sm font-bold"
            disabled={busy || !checkGate.canCheck}
            onClick={onCheck}
            type="button"
            variant={checkGate.canCheck ? 'default' : 'outline'}
          >
            <Check aria-hidden="true" className="size-4" />
            Kiểm tra
          </Button>
        </div>
        {checkGate.hint !== null ? (
          <p className="text-[10px] leading-snug font-bold text-muted-foreground">
            {checkGate.hint}
          </p>
        ) : null}
      </div>
    );
  } else if (activePlaying) {
    recordActions = <div className="mt-2">{stopButton}</div>;
  } else {
    recordActions = (
      <div className="mt-2 grid grid-cols-2 gap-1.5">
        <Button
          aria-label="Nghe mẫu một lượt"
          className="min-h-11 min-w-0 px-3 text-sm font-bold"
          disabled={busy || soundDisabled}
          onClick={onPlaySample}
          type="button"
          variant="outline"
        >
          <Play aria-hidden="true" className="size-4 fill-current" />
          Nghe mẫu
        </Button>
        <Button
          aria-haspopup={micUnexplained ? 'dialog' : undefined}
          aria-label="Ghi âm bản của bạn"
          data-drill-focus="record"
          className="min-h-11 min-w-0 px-3 text-sm font-bold"
          disabled={busy}
          onClick={handleRecordPress}
          type="button"
        >
          <Mic aria-hidden="true" className="size-4" />
          Ghi âm
        </Button>
      </div>
    );
  }

  return (
    <section
      className={`comic-panel flex flex-col gap-1 px-3 pt-1 pb-3 ${
        reviewed && !optionsOpen ? 'min-h-64' : ''
      }`}
      ref={cardRef}
    >
      <div className="flex items-center gap-2">
        <Badge
          className="comic-shadow-sm border-2 border-foreground bg-secondary text-[10px] font-black"
          variant="secondary"
        >
          {drillContextLabel({
            hasRange: true,
            rangeSource,
            activeIndex: currentIndex,
            total,
          })}
        </Badge>
        <span className="min-w-0 truncate font-mono text-[11px] font-bold tabular-nums text-muted-foreground">
          {drillRangeSummary(segment) ?? '—'}
        </span>
        <div className="ml-auto flex shrink-0 items-center gap-1">
          {onExplainSentence ? (
            <Button
              aria-label="Giải thích câu này"
              className={headerButton}
              disabled={busy}
              onClick={(event) => onExplainSentence(event.currentTarget)}
              size={headerSize}
              type="button"
              variant="ghost"
            >
              <Sparkles aria-hidden="true" className="size-4" />
            </Button>
          ) : null}
          {onEditManualRange ? (
            <Button
              aria-label="Chỉnh A/B thủ công"
              className={headerButton}
              disabled={busy}
              onClick={onEditManualRange}
              size={headerSize}
              type="button"
              variant="ghost"
            >
              <Scissors aria-hidden="true" className="size-4" />
            </Button>
          ) : null}
          <Button
            aria-controls={optionsId}
            aria-expanded={optionsOpen}
            aria-label={optionsOpen ? 'Đóng tuỳ chọn luyện' : 'Mở tuỳ chọn luyện'}
            className={headerButton}
            onClick={() => setOptionsOpen((open) => !open)}
            size={headerSize}
            type="button"
            variant="ghost"
          >
            <SlidersHorizontal aria-hidden="true" className="size-4" />
            {tightHeader ? null : 'Tuỳ chọn'}
          </Button>
        </div>
      </div>

      {/* Column-reverse opens the scroller at its end, the diff. */}
      <div
        className={
          reviewed ? 'flex min-h-0 flex-col-reverse overflow-y-auto' : 'contents'
        }
        data-answer-scroll={reviewed ? '' : undefined}
      >
        <div className={reviewed ? 'shrink-0' : 'contents'}>
          {segment.text.trim().length > 0 ? (
            <p
              className="mt-1 text-[13px] leading-snug font-bold"
              data-lookup-text=""
            >
              {segment.text}
            </p>
          ) : null}

          {showSheet ? (
            <div
              aria-labelledby={sheetTitleId}
              aria-modal="true"
              className="fixed inset-0 z-50 flex items-end justify-center"
              role="dialog"
            >
              <button
                aria-label="Đóng"
                className="absolute inset-0 bg-foreground/40"
                onClick={() => setSheetOpen(false)}
                type="button"
              />
              <div className="relative w-full max-w-[560px] rounded-t-2xl border-2 border-b-0 border-foreground bg-card p-4 pb-[max(1rem,env(safe-area-inset-bottom),var(--safe-area-inset-bottom,0px))]">
                <div
                  aria-hidden="true"
                  className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-foreground/30"
                />
                <p
                  className="text-sm leading-snug font-black"
                  id={sheetTitleId}
                >
                  Cho phép dùng micro?
                </p>
                <p className="mt-1 text-[11px] leading-snug font-bold">
                  RiffEcho cần quyền micro để ghi âm phần luyện nói của bạn và hiện
                  chữ Máy nghe. Bản ghi chỉ phát lại cho bạn nghe trên máy này.
                </p>
                <p className="mt-1 text-[10px] leading-snug font-bold text-muted-foreground">
                  {live.ready
                    ? disclosureFor(live.engine)
                    : ENGINE_PENDING_DISCLOSURE}
                </p>
                <div className="mt-3 grid grid-cols-2 gap-1.5">
                  <Button
                    className="min-h-11 px-3 text-sm"
                    onClick={() => setSheetOpen(false)}
                    data-drill-focus="later"
                    type="button"
                    variant="outline"
                  >
                    Để sau
                  </Button>
                  <Button
                    aria-label="Cho phép micro và ghi âm"
                    className="min-h-11 px-3 text-sm"
                    onClick={onRecord}
                    type="button"
                  >
                    <Mic aria-hidden="true" className="size-4" />
                    Cho phép
                  </Button>
                </div>
              </div>
            </div>
          ) : null}

          {showLive ? (
            <LiveTranscriptPanel
              engineLabel={live.engine === 'gemini' ? 'Gemini' : 'Trên máy'}
              error={live.error}
              interim={live.interim}
              status={live.status}
              text={live.text}
            />
          ) : live.ready && !live.supported ? (
            <p className="mt-1.5 text-[11px] leading-snug font-bold text-muted-foreground">
              Không có Máy nghe — tự nghe và so sánh.
            </p>
          ) : null}
          {reviewed && checkResult !== null ? (
            <div className="mt-2">
              <p className="text-[10px] font-black tracking-[0.08em] uppercase">
                Máy nghe nghe được
              </p>
              <DictationResultView
                extrasLabel="Máy nghe thêm"
                result={checkResult}
              />
            </div>
          ) : null}
        </div>
      </div>

      {recordActions}

      {rangeSource === 'manual' ? null : (
        <SentenceNavRow
          className={`mt-1.5 ${TOUCH_NAV_ROW}`}
          quiet
          disabled={busy}
          nextDisabled={!canNext}
          previousDisabled={!canPrevious}
          onNext={onNext}
          onPrevious={onPrevious}
          onSkip={onSkip}
        />
      )}

      {showStatus ? (
        <p
          aria-live="polite"
          className={
            statusHidden
              ? 'sr-only'
              : `mt-1.5 text-[11px] leading-snug font-bold ${statusTone}`
          }
          id={statusId}
          role="status"
        >
          {status}
        </p>
      ) : null}

      {optionsOpen ? (
        <div
          className="mt-2 space-y-2 border-t-2 border-dashed border-foreground/25 pt-2"
          id={optionsId}
        >
          <div>
            <p className="text-[10px] font-black tracking-[0.08em] uppercase">
              Tốc độ nghe mẫu
            </p>
            <ToggleGroup
              aria-label="Tốc độ nghe mẫu"
              className="comic-shadow-sm mt-1 w-full flex-wrap gap-0.5 rounded-lg border-2 border-foreground bg-card p-0.5"
              onValueChange={(values) => {
                const next = LUYEN_RATES.find(
                  (candidate) => String(candidate) === values[0],
                );
                if (next !== undefined) onRateChange(next);
              }}
              value={[String(rate)]}
            >
              {LUYEN_RATES.map((value) => (
                <ToggleGroupItem
                  className="min-h-11 min-w-0 flex-[1_1_30%] rounded-md px-2 text-sm font-black data-[pressed]:bg-primary data-[pressed]:text-primary-foreground min-[360px]:flex-[1_1_0%]"
                  key={value}
                  value={String(value)}
                >
                  {value}x
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>
          <p className="text-[10px] leading-snug font-bold text-muted-foreground">
            Bản ghi chỉ nằm trên máy và mất khi đổi câu, đổi chế độ hoặc rời video này.
          </p>
        </div>
      ) : null}
    </section>
  );
}
