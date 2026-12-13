/**
 * Luyện one-sentence card — mobile port of the extension's
 * `GuidedDrillCard` + `LiveTranscriptPanel` (spec §6.5, parity rule): same
 * header/status order, action state machine and copy. Mobile deltas per
 * spec: 44pt targets, waveform + timer instead of the auto-stop progress
 * bar, a first-run mic explanation sheet, and the engine badge. The take
 * and transcript live in memory for the current sentence only.
 */
import { useId, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Mic,
  Play,
  RotateCcw,
  SkipForward,
  SlidersHorizontal,
  Square,
  Volume2,
} from 'lucide-react';

import {
  DICTATION_RATES,
  type DictationRate,
  type DictationResult,
} from '@riff/lib/dictation';
import {
  drillCardStatus,
  drillContextLabel,
  drillRangeSummary,
} from '@riff/lib/drill-card';
import { formatTime } from '@riff/lib/format';
import type { LiveTranscriptStatus } from '@riff/lib/live-transcribe';
import type { Segment } from '@riff/lib/messages';
import type { MicErrorKind, MicPermissionState, RecorderError, RecorderStage } from '@riff/lib/recorder';

import { DictationResultBlock } from '@/screens/DictationCard';
import { LiveTranscriptPanel } from '@/screens/LiveTranscriptPanel';
import type { DrillCheckGate } from '@/state/drill-check';
import type { RecorderUiStage } from '@/state/use-recorder';

const DISCLOSURE =
  'Khi ghi, âm thanh chỉ ở trên máy để hệ thống nhận dạng giọng nói; RiffEcho không lưu âm thanh hay bản chép.';

export type DrillCardLiveView = {
  ready: boolean;
  supported: boolean;
  status: LiveTranscriptStatus;
  interim: string;
  text: string;
  error: string | null;
  engineLabel: string;
};

export type DrillCardProps = {
  segment: Segment;
  currentIndex: number;
  total: number;
  recorderStage: RecorderUiStage;
  permission: MicPermissionState;
  errorKind: MicErrorKind | null;
  bars: number[];
  elapsedMs: number;
  hasTake: boolean;
  takePlaying: boolean;
  samplePlaying: boolean;
  live: DrillCardLiveView;
  checkGate: DrillCheckGate;
  checkResult: DictationResult | null;
  rate: DictationRate;
  onRateChange: (rate: DictationRate) => void;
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
};

const BTN =
  'btn-press min-h-[44px] min-w-0 rounded-lg px-3 text-sm text-foreground';

function toRecorderError(kind: MicErrorKind): RecorderError {
  switch (kind) {
    case 'not-found':
      return 'mic-not-found';
    case 'failed':
      return 'mic-failed';
    default:
      return 'mic-denied';
  }
}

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

export function DrillCard(props: DrillCardProps) {
  const {
    segment,
    currentIndex,
    total,
    recorderStage,
    permission,
    errorKind,
    bars,
    elapsedMs,
    hasTake,
    takePlaying,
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
  } = props;
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [sheetDismissed, setSheetDismissed] = useState(false);
  const statusId = useId();
  const optionsId = useId();

  const capturing = recorderStage === 'requesting' || recorderStage === 'recording';
  const activePlaying = samplePlaying || takePlaying;
  const busy = capturing;
  const checked = checkResult !== null;
  const canPrevious = currentIndex > 0;
  const canNext = currentIndex < total - 1;
  const showLive =
    live.ready &&
    live.supported &&
    (live.status !== 'idle' || hasTake || capturing);
  const showSheet =
    permission === 'prompt' &&
    recorderStage === 'idle' &&
    !hasTake &&
    !sheetDismissed;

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
    playbackError: null,
    disabledReason: null,
    manualDisabled: false,
  });
  const statusTone =
    errorKind !== null || permission === 'denied'
      ? 'text-destructive'
      : 'text-muted-foreground';

  const playbackActions = (
    <div className="grid grid-cols-2 gap-1.5">
      <button
        aria-label="Nghe mẫu"
        className={`${BTN} bg-background`}
        disabled={busy}
        onClick={onPlaySample}
        type="button"
      >
        <Play aria-hidden="true" className="size-4 fill-current" />
        Nghe mẫu
      </button>
      <button
        aria-label="Nghe giọng mình"
        className={`${BTN} bg-background`}
        disabled={busy || !hasTake}
        onClick={onToggleTakePlayback}
        type="button"
      >
        <Volume2 aria-hidden="true" className="size-4" />
        Nghe giọng mình
      </button>
    </div>
  );

  const retryAction = (
    <button
      aria-label="Thử lại — ghi đè bản ghi hiện tại"
      className={`${BTN} w-full bg-secondary text-secondary-foreground`}
      disabled={busy}
      onClick={onRetry}
      type="button"
    >
      <RotateCcw aria-hidden="true" className="size-4" />
      Thử lại
    </button>
  );

  let recordActions: React.ReactNode;
  if (capturing) {
    recordActions = (
      <div className="mt-2">
        <button
          aria-label={
            recorderStage === 'recording'
              ? 'Dừng ghi âm bản nói'
              : 'Huỷ bản ghi đang chuẩn bị'
          }
          className={`${BTN} w-full bg-destructive text-destructive-foreground`}
          onClick={onStopRecord}
          type="button"
        >
          <Square aria-hidden="true" className="size-4 fill-current" />
          {recorderStage === 'recording' ? 'Dừng' : 'Huỷ'}
        </button>
        {recorderStage === 'recording' ? (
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
              {formatTime(elapsedMs / 1000)}
            </span>
          </div>
        ) : null}
      </div>
    );
  } else if (activePlaying) {
    recordActions = (
      <div className="mt-2">
        <button
          aria-label="Dừng phát"
          className={`${BTN} w-full bg-destructive text-destructive-foreground`}
          onClick={onStopPlayback}
          type="button"
        >
          <Square aria-hidden="true" className="size-4 fill-current" />
          Dừng
        </button>
      </div>
    );
  } else if (hasTake && checked) {
    recordActions = (
      <div className="mt-2 flex flex-col gap-1.5">
        <div>
          <p className="text-[10px] font-black tracking-[0.08em] uppercase">
            Máy nghe nghe được
          </p>
          <div className="max-h-[28vh] overflow-y-auto overscroll-contain">
            <DictationResultBlock
              extrasLabel="Máy nghe thêm"
              result={checkResult}
              showCounts
            />
          </div>
          <p className="mt-1 text-[10px] leading-snug font-bold text-muted-foreground">
            Đây là chữ Máy nghe nghe được, không phải điểm phát âm.
          </p>
        </div>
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
          <button
            aria-describedby={statusId}
            aria-label="Kiểm tra — so chữ Máy nghe với câu đích"
            className={`${BTN} bg-primary text-primary-foreground`}
            disabled={busy || !checkGate.canCheck}
            onClick={onCheck}
            type="button"
          >
            <Check aria-hidden="true" className="size-4" />
            Kiểm tra
          </button>
        </div>
        {checkGate.hint !== null ? (
          <p className="text-[10px] leading-snug font-bold text-muted-foreground">
            {checkGate.hint}
          </p>
        ) : null}
      </div>
    );
  } else {
    recordActions = (
      <div className="mt-2 grid grid-cols-2 gap-1.5">
        <button
          aria-label="Nghe mẫu một lượt"
          className={`${BTN} bg-background`}
          disabled={busy}
          onClick={onPlaySample}
          type="button"
        >
          <Play aria-hidden="true" className="size-4 fill-current" />
          Nghe mẫu
        </button>
        <button
          aria-label="Ghi âm bản của bạn"
          className={`${BTN} bg-primary text-primary-foreground`}
          disabled={busy}
          onClick={onRecord}
          type="button"
        >
          <Mic aria-hidden="true" className="size-4" />
          Ghi âm
        </button>
      </div>
    );
  }

  return (
    <section className="comic-panel flex flex-col gap-1 p-3">
      <div className="flex items-center gap-2">
        <span className="comic-shadow-sm rounded-md border-2 border-foreground bg-secondary px-1.5 py-0.5 text-[10px] font-black text-secondary-foreground">
          {drillContextLabel({
            hasRange: true,
            rangeSource: 'segment',
            activeIndex: currentIndex,
            total,
          })}
        </span>
        <span className="min-w-0 truncate font-mono text-[11px] font-bold tabular-nums text-muted-foreground">
          {drillRangeSummary(segment) ?? '—'}
        </span>
        <button
          aria-controls={optionsId}
          aria-expanded={optionsOpen}
          aria-label={optionsOpen ? 'Đóng tuỳ chọn luyện' : 'Mở tuỳ chọn luyện'}
          className="ml-auto flex min-h-[44px] shrink-0 items-center gap-1 px-2 text-[10px] font-black tracking-[0.08em] uppercase"
          onClick={() => setOptionsOpen((open) => !open)}
          type="button"
        >
          <SlidersHorizontal aria-hidden="true" className="size-4" />
          Tuỳ chọn
        </button>
      </div>

      <p className="mt-1 line-clamp-2 text-[13px] leading-snug font-bold">
        {segment.text}
      </p>

      {showSheet ? (
        <div className="mt-2 rounded-lg border-2 border-foreground bg-secondary/50 p-2.5">
          <p className="text-[11px] leading-snug font-black">
            Cho phép dùng micro?
          </p>
          <p className="mt-1 text-[11px] leading-snug font-bold">
            RiffEcho cần quyền micro để ghi âm phần luyện nói của bạn và hiện
            chữ Máy nghe. Bản ghi chỉ phát lại cho bạn nghe trên máy này.
          </p>
          <p className="mt-1 text-[10px] leading-snug font-bold text-muted-foreground">
            {DISCLOSURE}
          </p>
          <div className="mt-2 grid grid-cols-2 gap-1.5">
            <button
              className={`${BTN} bg-background`}
              onClick={() => setSheetDismissed(true)}
              type="button"
            >
              Để sau
            </button>
            <button
              aria-label="Cho phép micro và ghi âm"
              className={`${BTN} bg-primary text-primary-foreground`}
              onClick={onRecord}
              type="button"
            >
              <Mic aria-hidden="true" className="size-4" />
              Cho phép
            </button>
          </div>
        </div>
      ) : null}

      {showLive ? (
        <LiveTranscriptPanel
          engineLabel={live.engineLabel}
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

      {recordActions}

      <div className="mt-1.5 grid grid-cols-3 gap-1.5">
        <button
          aria-label="Câu trước"
          className={`${BTN} bg-background px-1`}
          disabled={busy || !canPrevious}
          onClick={onPrevious}
          type="button"
        >
          <ChevronLeft aria-hidden="true" className="size-4" />
          Câu trước
        </button>
        <button
          aria-label="Câu sau"
          className={`${BTN} bg-background px-1`}
          disabled={busy || !canNext}
          onClick={onNext}
          type="button"
        >
          Câu sau
          <ChevronRight aria-hidden="true" className="size-4" />
        </button>
        <button
          aria-label="Bỏ qua câu này"
          className={`${BTN} bg-background px-1`}
          disabled={busy}
          onClick={onSkip}
          type="button"
        >
          <SkipForward aria-hidden="true" className="size-4" />
          Bỏ qua
        </button>
      </div>

      {live.ready && live.supported ? (
        <p className="mt-1.5 text-[10px] leading-snug font-bold text-muted-foreground">
          {DISCLOSURE}
        </p>
      ) : null}

      <p
        aria-live="polite"
        className={`mt-1.5 text-[11px] leading-snug font-bold ${statusTone}`}
        id={statusId}
        role="status"
      >
        {status}
      </p>

      {optionsOpen ? (
        <div
          className="mt-2 max-h-[45vh] space-y-2 overflow-y-auto border-t-2 border-dashed border-foreground/25 pt-2"
          id={optionsId}
        >
          <div>
            <p className="text-[10px] font-black tracking-[0.08em] uppercase">
              Tốc độ nghe mẫu
            </p>
            <div
              aria-label="Tốc độ nghe mẫu"
              className="comic-shadow-sm mt-1 flex gap-0.5 rounded-lg border-2 border-foreground bg-card p-0.5"
              role="group"
            >
              {DICTATION_RATES.map((value) => (
                <button
                  aria-pressed={rate === value}
                  className={`min-h-[44px] flex-1 rounded-md px-2 text-sm font-black ${
                    rate === value
                      ? 'bg-primary text-primary-foreground'
                      : 'text-foreground'
                  }`}
                  key={value}
                  onClick={() => onRateChange(value)}
                  type="button"
                >
                  {value}x
                </button>
              ))}
            </div>
          </div>
          <p className="text-[10px] leading-snug font-bold text-muted-foreground">
            Bản ghi đã lưu chỉ nằm trên máy và mất khi đóng panel.
          </p>
        </div>
      ) : null}
    </section>
  );
}
