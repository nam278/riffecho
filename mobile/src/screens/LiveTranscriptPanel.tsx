/**
 * **Máy nghe** block inside Luyện — mobile port of the extension's
 * `LiveTranscriptPanel`: exactly what the engine heard, never a score.
 * Mobile adds the engine badge (**Trên máy** per spec §6.5) beside the
 * extension's direct-live indicator.
 */
import { useEffect, useRef } from 'react';

import type { LiveTranscriptStatus } from '@riff/lib/live-transcribe';

export type LiveTranscriptPanelProps = {
  status: LiveTranscriptStatus;
  interim: string;
  /** Settled transcript of the current take. */
  text: string;
  error: string | null;
  engineLabel: string;
};

const EMPTY_TEXT = 'Chưa nghe được từ tiếng Anh nào.';

export function LiveTranscriptPanel({
  status,
  interim,
  text,
  error,
  engineLabel,
}: LiveTranscriptPanelProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const hasText = text.trim().length > 0;
  const liveNow = status === 'connecting' || status === 'listening';

  useEffect(() => {
    const node = scrollRef.current;
    if (node !== null) {
      node.scrollTop = node.scrollHeight;
    }
  }, [text, interim]);

  const statusLabel =
    status === 'connecting'
      ? 'Đang kết nối…'
      : status === 'listening' && !hasText && !interim
        ? 'Đang nghe…'
        : status === 'done' && !hasText
          ? EMPTY_TEXT
          : status === 'error' && !hasText
            ? (error ?? EMPTY_TEXT)
            : null;

  return (
    <div
      aria-label="Máy nghe"
      className="mt-1.5 rounded-lg border-2 border-dashed border-foreground/40 bg-card/70 p-2"
      role="region"
    >
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-[10px] font-black tracking-[0.08em] uppercase">
          Máy nghe
        </p>
        <span className="rounded-sm border border-foreground bg-secondary px-1 text-[9px] font-black tracking-[0.08em] text-secondary-foreground uppercase">
          {engineLabel}
        </span>
        {liveNow ? (
          <span className="ml-auto inline-flex items-center gap-1 text-[9px] font-black tracking-[0.08em] text-muted-foreground uppercase">
            <span
              aria-hidden="true"
              className={`size-1.5 rounded-full ${
                status === 'connecting'
                  ? 'bg-muted-foreground'
                  : 'animate-pulse bg-primary'
              }`}
            />
            {status === 'connecting' ? 'Kết nối' : 'Trực tiếp'}
          </span>
        ) : null}
      </div>

      {hasText || interim ? (
        <div
          aria-live="polite"
          className="mt-1 max-h-14 overflow-y-auto overscroll-contain text-[12px] leading-snug font-bold"
          ref={scrollRef}
        >
          <span>{text}</span>
          {interim ? (
            <span
              className={`text-muted-foreground italic ${text ? 'ml-1' : ''}`}
            >
              {interim}
            </span>
          ) : null}
        </div>
      ) : null}

      {statusLabel !== null ? (
        <p
          aria-live="polite"
          className={`text-[11px] leading-snug font-bold ${
            status === 'error' ? 'text-destructive' : 'text-muted-foreground'
          }`}
          role={status === 'error' ? 'alert' : 'status'}
        >
          {statusLabel}
        </p>
      ) : null}

      {status === 'error' && (hasText || interim) ? (
        <p
          className="mt-0.5 text-[10px] leading-snug font-bold text-destructive"
          role="alert"
        >
          {error ?? EMPTY_TEXT}
        </p>
      ) : null}
    </div>
  );
}
