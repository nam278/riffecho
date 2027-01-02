import { useEffect, useRef, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Slider } from '@/components/ui/slider';
import {
  EXTERNAL_SUBTITLE_OFFSET_MAX_SECONDS,
  EXTERNAL_SUBTITLE_OFFSET_MIN_SECONDS,
  clampExternalSubtitleOffset,
  externalSubtitleOffsetDirection,
  formatExternalSubtitleOffset,
  type ExternalSubtitleSlot,
} from '@/lib/external-subtitle';

const OFFSET_SLIDER_LIMIT_SECONDS = 30;
const OFFSET_STEP_SECONDS = 0.1;

const OFFSET_DIRECTION_COPY: Record<
  ReturnType<typeof externalSubtitleOffsetDirection>,
  string
> = {
  later: 'trễ hơn',
  earlier: 'sớm hơn',
  exact: 'khớp',
};

function formatOffsetInput(offsetSeconds: number): string {
  return String(clampExternalSubtitleOffset(offsetSeconds));
}

function firstSliderValue(value: number | readonly number[]): number | null {
  if (typeof value === 'number') {
    return value;
  }
  const first = value[0];
  return typeof first === 'number' ? first : null;
}

/**
 * One compact offset row (slider ±30 s + numeric input ±3600 s at 0.1 s step +
 * reset 0) for a single subtitle line. The parent decides which rows exist.
 */
export function ExternalSubtitleOffsetRow({
  label,
  slot,
  offsetSeconds,
  resetToken,
  onOffsetChange,
}: {
  label: string;
  slot: ExternalSubtitleSlot;
  offsetSeconds: number;
  /** Changing this resets the numeric field (new track loaded). */
  resetToken: unknown;
  onOffsetChange: (offsetSeconds: number) => void;
}) {
  const clampedOffset = clampExternalSubtitleOffset(offsetSeconds);
  const sliderOffset = Math.min(
    OFFSET_SLIDER_LIMIT_SECONDS,
    Math.max(-OFFSET_SLIDER_LIMIT_SECONDS, clampedOffset),
  );
  const [offsetInput, setOffsetInput] = useState(() =>
    formatOffsetInput(clampedOffset),
  );
  const offsetInputFocusedRef = useRef(false);
  const lineLabel = label.toLocaleLowerCase('vi');

  // Keep the number input in sync with the applied offset unless the learner
  // is typing in it (avoids rewriting "1." to "1" mid-edit).
  useEffect(() => {
    if (!offsetInputFocusedRef.current) {
      setOffsetInput(formatOffsetInput(clampedOffset));
    }
  }, [clampedOffset]);

  // Reset the field whenever the line's track changes or is removed; offset
  // changes alone keep the learner's in-progress text.
  useEffect(() => {
    offsetInputFocusedRef.current = false;
    setOffsetInput(formatOffsetInput(clampedOffset));
  }, [resetToken]);

  return (
    <div
      className="flex flex-col gap-1 border-foreground/10 [&+&]:border-t [&+&]:pt-1.5"
      data-offset-slot={slot}
    >
      <div className="flex min-w-0 items-center justify-between gap-2">
        <span className="shrink-0 rounded-sm bg-background/70 px-1 text-[10px] leading-tight font-black tracking-[0.08em] text-muted-foreground uppercase">
          {label}
        </span>
        <span className="flex shrink-0 items-baseline gap-1">
          <span className="font-mono text-[11px] font-bold text-foreground">
            {formatExternalSubtitleOffset(clampedOffset)}
          </span>
          <span className="text-[10px] font-bold text-muted-foreground">
            {OFFSET_DIRECTION_COPY[
              externalSubtitleOffsetDirection(clampedOffset)
            ]}
          </span>
        </span>
      </div>
      <Slider
        aria-label={`Tinh chỉnh lệch thời gian dòng ${lineLabel}`}
        max={OFFSET_SLIDER_LIMIT_SECONDS}
        min={-OFFSET_SLIDER_LIMIT_SECONDS}
        onValueChange={(next) => {
          const parsed = firstSliderValue(next);
          if (parsed !== null) {
            onOffsetChange(clampExternalSubtitleOffset(parsed));
          }
        }}
        step={OFFSET_STEP_SECONDS}
        value={[sliderOffset]}
      />
      <div className="flex items-center gap-1.5">
        <Input
          aria-label={`Lệch thời gian dòng ${lineLabel} (giây)`}
          className="h-7 w-20 font-mono text-[11px] font-bold"
          inputMode="decimal"
          max={EXTERNAL_SUBTITLE_OFFSET_MAX_SECONDS}
          min={EXTERNAL_SUBTITLE_OFFSET_MIN_SECONDS}
          onBlur={() => {
            offsetInputFocusedRef.current = false;
            setOffsetInput(formatOffsetInput(clampedOffset));
          }}
          onChange={(event) => {
            const raw = event.currentTarget.value;
            setOffsetInput(raw);
            if (raw.trim() === '') {
              return;
            }
            const parsed = Number(raw);
            if (Number.isFinite(parsed)) {
              onOffsetChange(clampExternalSubtitleOffset(parsed));
            }
          }}
          onFocus={() => {
            offsetInputFocusedRef.current = true;
          }}
          step={OFFSET_STEP_SECONDS}
          type="number"
          value={offsetInput}
        />
        <span className="text-[10px] font-bold text-muted-foreground">giây</span>
        <Button
          aria-label={`Đặt lại lệch thời gian dòng ${lineLabel} về 0`}
          className="ml-auto h-7 px-2 text-[11px] font-black"
          disabled={clampedOffset === 0}
          onClick={() => {
            setOffsetInput('0');
            onOffsetChange(0);
          }}
          size="sm"
          type="button"
          variant="ghost"
        >
          Đặt lại 0
        </Button>
      </div>
    </div>
  );
}
