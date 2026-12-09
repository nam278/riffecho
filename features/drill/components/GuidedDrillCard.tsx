import {
  Mic,
  PanelRight,
  Play,
  RotateCcw,
  Scissors,
  ShieldAlert,
  SkipForward,
  SlidersHorizontal,
  Square,
  Volume2,
} from 'lucide-react';
import { useId, useState } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import {
  liveTranscriptCardHint,
  liveTranscriptDisclosure,
} from '@/features/ai/settings-view';
import { LoopBar } from '@/features/drill/components/LoopBar';
import { LiveTranscriptPanel } from '@/features/drill/components/LiveTranscriptPanel';
import type {
  LiveTranscriptEngine,
  LiveTranscriptStatus,
} from '@/features/drill/hooks/useLiveTranscript';
import {
  drillCardStatus,
  drillContextLabel,
  drillRangeSummary,
} from '@/lib/drill-card';
import type { DeviceSpeechAvailability } from '@/lib/device-speech';
import { formatTime } from '@/lib/format';
import type { LoopPhase } from '@/lib/loop';
import {
  isRecorderActive,
  isRecorderCapturing,
  isRecorderPreparing,
  type RecorderError,
  type RecorderStage,
  type Take,
  type TakePlaybackStage,
} from '@/lib/recorder';
import { cn } from '@/lib/utils';

type RangeView = {
  startMs: number;
  endMs: number;
  source: 'segment' | 'manual';
};

type RecorderView = {
  stage: RecorderStage;
  elapsedMs: number;
  autoStopMs: number;
  error: RecorderError | null;
  micBlocked: boolean;
  audioWarning: string | null;
};

type PlaybackView = {
  stage: TakePlaybackStage;
  running: boolean;
  error: string | null;
};

type LiveView = {
  /** False until the stored engine preference has loaded. */
  ready: boolean;
  supported: boolean;
  status: LiveTranscriptStatus;
  interim: string;
  finals: string[];
  text: string;
  error: string | null;
  /** v1.33: the disclosure and pre-roll hint branch on the real engine. */
  engine: LiveTranscriptEngine;
  /** On-device pack status; null while Gemini is preferred. */
  availability: DeviceSpeechAvailability | null;
  /** The in-page iframe blocked on-device recognition by policy. */
  policyBlocked: boolean;
};

export type GuidedDrillCardProps = {
  range: RangeView | null;
  activeIndex: number;
  total: number;
  sentenceText: string | null;
  sentenceTranslation: string | null;
  loopPhase: LoopPhase;
  /** The current take; v1.33 keeps one and replaces it on Thử lại. */
  take: Take | null;
  /** Current recording's live transcript; never persisted or scored. */
  live: LiveView;
  recorder: RecorderView;
  playback: PlaybackView;
  rate: number;
  controlsDisabled: boolean;
  /** Ad/live/no-video copy; a missing range has its own guidance. */
  disabledReason: string | null;
  manualDisabled: boolean;
  canRecord: boolean;
  nextAvailable: boolean;
  onPlay: () => void;
  onStop: () => void;
  onRecord: () => void;
  onStopRecord: () => void;
  onPlayTake: (take: Take) => void;
  onRetry: () => void;
  onNext: () => void;
  onSkip: () => void;
  onOpenManual: () => void;
  onOpenMicSettings: () => void;
  /**
   * v1.24: present only inside the in-page iframe. The page's
   * Permissions-Policy can block the mic there, so the only fix is recording
   * in the Chrome side panel.
   */
  onRecordInSidePanel: (() => void) | null;
  onRateChange: (rate: number) => void;
  onRateCommit: (rate: number) => void;
};

const actionClass =
  'h-10 min-w-0 px-1 text-[11px] font-black tracking-[0.06em] uppercase';
const linkClass =
  'h-7 w-full text-[10px] font-bold tracking-[0.04em] text-muted-foreground underline underline-offset-2';

/**
 * Sticky one-sentence Luyện card (v1.33): hear the sample, record, hear your
 * own voice, retry over the same take, or move on. One take at a time; nothing
 * auto-plays after recording or advancing.
 */
export function GuidedDrillCard({
  range,
  activeIndex,
  total,
  sentenceText,
  sentenceTranslation,
  loopPhase,
  take,
  live,
  recorder,
  playback,
  rate,
  controlsDisabled,
  disabledReason,
  manualDisabled,
  canRecord,
  nextAvailable,
  onPlay,
  onStop,
  onRecord,
  onStopRecord,
  onPlayTake,
  onRetry,
  onNext,
  onSkip,
  onOpenManual,
  onOpenMicSettings,
  onRecordInSidePanel,
  onRateChange,
  onRateCommit,
}: GuidedDrillCardProps) {
  const [optionsOpen, setOptionsOpen] = useState(false);
  const statusId = useId();
  const optionsId = useId();

  const hasRange = range !== null;
  const hasTake = take !== null;
  const samplePlaying = loopPhase === 'playing' || loopPhase === 'gap';
  const capturing =
    isRecorderPreparing(recorder.stage) ||
    isRecorderCapturing(recorder.stage);
  const saving = recorder.stage === 'saving';
  const busy = isRecorderActive(recorder.stage);
  const showLive =
    live.ready &&
    live.supported &&
    (live.status !== 'idle' ||
      hasTake ||
      recorder.stage === 'recording' ||
      saving);
  const liveHint = live.ready
    ? liveTranscriptCardHint({
        engine: live.engine,
        supported: live.supported,
        availability: live.availability,
      })
    : null;
  const activePlaying = playback.running || samplePlaying;
  const micPolicyBlocked = recorder.error === 'mic-policy-blocked';

  const status = drillCardStatus({
    hasRange,
    hasTake,
    nextAvailable,
    recorderStage: recorder.stage,
    recorderError: recorder.error,
    micBlocked: recorder.micBlocked,
    samplePlaying,
    playbackStage: playback.running ? playback.stage : 'idle',
    playbackError: playback.error,
    disabledReason: controlsDisabled ? disabledReason : null,
    manualDisabled,
  });
  const contextLabel = drillContextLabel({
    hasRange,
    rangeSource: range?.source ?? null,
    activeIndex,
    total,
  });
  const rangeSummary = drillRangeSummary(range);
  const statusTone =
    recorder.micBlocked ||
    recorder.error !== null ||
    playback.error !== null ||
    (controlsDisabled && disabledReason !== null)
      ? 'text-destructive'
      : 'text-muted-foreground';

  const stopLabel = recorder.stage === 'recording' ? 'Dừng' : 'Huỷ';
  // A Permissions-Policy block cannot be granted away inside the iframe, so
  // this card replaces the mic-settings path instead of looking fixable.
  const policyHandoff = micPolicyBlocked ? (
    <div className="rounded-lg border-2 border-foreground/60 bg-secondary/50 p-2">
      <p className="text-[11px] leading-snug font-bold">
        Trang YouTube chặn micro trong panel nhúng (Permissions-Policy).
      </p>
      {onRecordInSidePanel ? (
        <Button
          aria-label="Ghi trong side panel Chrome"
          className={cn(actionClass, 'mt-1.5 w-full')}
          onClick={onRecordInSidePanel}
          type="button"
        >
          <PanelRight aria-hidden="true" />
          Ghi trong side panel Chrome
        </Button>
      ) : null}
    </div>
  ) : null;

  const micSettingsAction =
    recorder.micBlocked && !micPolicyBlocked ? (
      <Button
        aria-label="Mở cài đặt micro của extension"
        className={cn(actionClass, 'w-full')}
        onClick={onOpenMicSettings}
        type="button"
        variant="secondary"
      >
        <ShieldAlert aria-hidden="true" />
        Mở cài đặt micro
      </Button>
    ) : null;

  // On-device recognition itself was blocked by the page policy (not the
  // microphone). Only the Chrome side panel can record there, so the card
  // offers the handoff instead of pretending a retry will work.
  const speechPolicyHandoff = live.policyBlocked ? (
    <div className="mt-1.5 rounded-lg border-2 border-foreground/60 bg-secondary/50 p-2">
      <p className="text-[11px] leading-snug font-bold">
        Trang YouTube chặn nhận dạng trên máy trong panel nhúng
        (Permissions-Policy).
      </p>
      {onRecordInSidePanel ? (
        <Button
          aria-label="Ghi trong side panel Chrome"
          className={cn(actionClass, 'mt-1.5 w-full')}
          onClick={onRecordInSidePanel}
          type="button"
        >
          <PanelRight aria-hidden="true" />
          Ghi trong side panel Chrome
        </Button>
      ) : null}
    </div>
  ) : null;

  const recordActions = (() => {
    if (capturing || saving) {
      return (
        <div className="mt-2">
          {capturing ? (
            <Button
              aria-label={
                recorder.stage === 'recording'
                  ? 'Dừng ghi âm bản nói'
                  : 'Huỷ bản ghi đang chuẩn bị'
              }
              className={cn(actionClass, 'w-full')}
              onClick={onStopRecord}
              type="button"
              variant="destructive"
            >
              <Square aria-hidden="true" className="size-4 fill-current" />
              {stopLabel}
            </Button>
          ) : (
            <Button
              className={cn(actionClass, 'w-full')}
              disabled
              type="button"
              variant="secondary"
            >
              Đang lưu…
            </Button>
          )}
          {recorder.stage === 'recording' || saving ? (
            <div className="mt-1.5 flex items-center gap-2">
              <Progress
                aria-label="Thời lượng bản ghi"
                className={cn(
                  'min-w-0 flex-1 gap-0',
                  '[&_[data-slot=progress-track]]:h-2 [&_[data-slot=progress-track]]:border-2',
                  '[&_[data-slot=progress-track]]:border-foreground [&_[data-slot=progress-track]]:bg-card',
                  '[&_[data-slot=progress-indicator]]:bg-primary',
                )}
                max={Math.max(1, recorder.autoStopMs)}
                value={Math.min(recorder.elapsedMs, recorder.autoStopMs)}
              />
              <span className="shrink-0 font-mono text-[11px] font-bold tabular-nums">
                {formatTime(recorder.elapsedMs / 1000)} /{' '}
                {formatTime(recorder.autoStopMs / 1000)}
              </span>
            </div>
          ) : null}
        </div>
      );
    }

    if (activePlaying) {
      return (
        <div className="mt-2">
          <Button
            aria-label="Dừng phát"
            className={cn(actionClass, 'w-full')}
            onClick={onStop}
            type="button"
            variant="destructive"
          >
            <Square aria-hidden="true" className="size-4 fill-current" />
            Dừng
          </Button>
        </div>
      );
    }

    if (!hasRange) {
      return (
        <div className="mt-2">
          <Button
            aria-label="Đặt A/B thủ công để luyện"
            className={cn(actionClass, 'w-full')}
            disabled={controlsDisabled || manualDisabled}
            onClick={onOpenManual}
            type="button"
          >
            <Scissors aria-hidden="true" />
            Đặt A/B
          </Button>
        </div>
      );
    }

    if (hasTake) {
      return (
        <div className="mt-2 space-y-1.5">
          <div className="grid grid-cols-2 gap-1.5">
            <Button
              aria-label="Nghe mẫu"
              className={actionClass}
              disabled={busy || controlsDisabled}
              onClick={onPlay}
              type="button"
              variant="outline"
            >
              <Play aria-hidden="true" className="fill-current" />
              Nghe mẫu
            </Button>
            <Button
              aria-label="Nghe giọng mình"
              className={actionClass}
              disabled={busy}
              onClick={() => onPlayTake(take)}
              type="button"
              variant="outline"
            >
              <Volume2 aria-hidden="true" />
              Nghe giọng mình
            </Button>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <Button
              aria-label="Thử lại — ghi đè bản ghi hiện tại"
              className={actionClass}
              disabled={!canRecord}
              onClick={onRetry}
              type="button"
              variant="secondary"
            >
              <RotateCcw aria-hidden="true" />
              Thử lại
            </Button>
            <Button
              aria-describedby={statusId}
              aria-label={
                nextAvailable
                  ? 'Câu tiếp — sang câu kế tiếp'
                  : 'Câu tiếp — đã hết danh sách câu'
              }
              className={actionClass}
              disabled={!nextAvailable || controlsDisabled}
              onClick={onNext}
              type="button"
            >
              <SkipForward aria-hidden="true" />
              Câu tiếp
            </Button>
          </div>
          {/* A saved take must stay playable/advanceable even when the mic is
              blocked; the handoff only replaces the retry path. */}
          {micPolicyBlocked
            ? policyHandoff
            : recorder.micBlocked
              ? micSettingsAction
              : null}
        </div>
      );
    }

    if (micPolicyBlocked) {
      return <div className="mt-2">{policyHandoff}</div>;
    }

    if (recorder.micBlocked) {
      return <div className="mt-2">{micSettingsAction}</div>;
    }

    return (
      <div className="mt-2">
        <div className="grid grid-cols-2 gap-1.5">
          <Button
            aria-label="Nghe mẫu một lượt"
            className={actionClass}
            disabled={controlsDisabled || busy}
            onClick={onPlay}
            type="button"
            variant="outline"
          >
            <Play aria-hidden="true" className="fill-current" />
            Nghe mẫu
          </Button>
          <Button
            aria-label="Ghi âm bản của bạn"
            className={actionClass}
            disabled={!canRecord}
            onClick={onRecord}
            type="button"
          >
            <Mic aria-hidden="true" />
            Ghi âm
          </Button>
        </div>
        <Button
          aria-label="Bỏ qua câu này"
          aria-describedby={statusId}
          className={cn(linkClass, 'mt-1')}
          disabled={!nextAvailable || controlsDisabled}
          onClick={onSkip}
          type="button"
          variant="ghost"
        >
          Bỏ qua
        </Button>
      </div>
    );
  })();

  return (
    <section
      aria-label="Luyện câu này"
      className="shrink-0 border-t-2 border-foreground bg-card/95 px-3 pt-2 pb-[max(0.6rem,env(safe-area-inset-bottom))]"
    >
      <div className="flex items-center gap-2">
        <Badge
          className="comic-shadow-sm border-2 border-foreground bg-secondary text-[10px] font-black"
          variant="secondary"
        >
          {contextLabel}
        </Badge>
        <span className="min-w-0 truncate font-mono text-[11px] font-bold tabular-nums text-muted-foreground">
          {rangeSummary ?? '—'}
        </span>
        <Button
          aria-controls={optionsId}
          aria-expanded={optionsOpen}
          aria-label={optionsOpen ? 'Đóng tuỳ chọn luyện' : 'Mở tuỳ chọn luyện'}
          className="ml-auto h-7 shrink-0 px-1.5 text-[10px] font-black tracking-[0.08em] uppercase"
          onClick={() => setOptionsOpen((open) => !open)}
          type="button"
          variant="ghost"
        >
          <SlidersHorizontal aria-hidden="true" />
          Tuỳ chọn
        </Button>
      </div>

      {sentenceText ? (
        <p className="mt-1 line-clamp-2 text-[13px] leading-snug font-bold">
          {sentenceText}
        </p>
      ) : null}
      {sentenceTranslation ? (
        <p className="line-clamp-1 text-[11px] leading-snug text-muted-foreground">
          {sentenceTranslation}
        </p>
      ) : null}

      {showLive ? (
        <LiveTranscriptPanel
          error={live.error}
          finals={live.finals}
          interim={live.interim}
          status={live.status}
          text={live.text}
        />
      ) : null}

      {speechPolicyHandoff}

      {liveHint !== null ? (
        <p className="mt-1.5 text-[10px] leading-snug font-bold text-muted-foreground">
          {liveHint}
        </p>
      ) : null}

      {recordActions}

      {live.ready && live.supported ? (
        <p className="mt-1.5 text-[10px] leading-snug font-bold text-muted-foreground">
          {liveTranscriptDisclosure(live.engine)}
        </p>
      ) : null}

      <p
        aria-live="polite"
        className={cn('mt-1.5 text-[11px] leading-snug font-bold', statusTone)}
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
          <LoopBar
            disabled={controlsDisabled}
            onRateChange={onRateChange}
            onRateCommit={onRateCommit}
            rate={rate}
          />

          <Button
            aria-label="Chỉnh A/B thủ công"
            aria-pressed={range?.source === 'manual'}
            className="h-8 w-full text-[10px] font-black tracking-[0.08em] uppercase"
            disabled={manualDisabled || busy}
            onClick={onOpenManual}
            type="button"
            variant="outline"
          >
            <Scissors aria-hidden="true" />
            Chỉnh A/B
          </Button>

          {recorder.audioWarning ? (
            <p className="text-[10px] font-bold text-muted-foreground">
              {recorder.audioWarning}
            </p>
          ) : null}

          {playback.error ? (
            <p className="text-[10px] font-bold text-destructive" role="alert">
              {playback.error}
            </p>
          ) : null}

          <p className="text-[10px] leading-snug font-bold text-muted-foreground">
            Bản ghi chỉ nằm trên máy, trong phiên này; không gửi đi và mất khi
            đóng panel.
          </p>
        </div>
      ) : null}
    </section>
  );
}
