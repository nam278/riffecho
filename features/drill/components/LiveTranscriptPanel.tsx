import { useEffect, useRef } from 'react';

import type { LiveTranscriptStatus } from '@/features/drill/hooks/useLiveTranscript';
import { LIVE_TRANSCRIPT_UNSUPPORTED_COPY } from '@/features/drill/live-transcribe';
import { cn } from '@/lib/utils';

export type LiveTranscriptPanelProps = {
  /** Provider capability (ready + live transport). */
  supported: boolean;
  status: LiveTranscriptStatus;
  interim: string;
  finals: string[];
  text: string;
  error: string | null;
};

const EMPTY_TEXT = 'Chưa nghe được từ tiếng Anh nào.';

/**
 * Compact **Máy nghe** block inside Luyện: exactly what Gemini heard, with no
 * score, percentage, diff or target comparison. It line-clamps/scrolls so the
 * primary Đạt/Luyện lại actions stay on screen.
 */
export function LiveTranscriptPanel({
  supported,
  status,
  interim,
  finals,
  text,
  error,
}: LiveTranscriptPanelProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const hasText = text.trim().length > 0;

  useEffect(() => {
    const node = scrollRef.current;
    if (node !== null) {
      node.scrollTop = node.scrollHeight;
    }
  }, [text]);

  const statusLabel = !supported
    ? null
    : status === 'connecting'
      ? 'Đang kết nối…'
      : status === 'listening' && !hasText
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
    >
      <div className="flex items-center gap-2">
        <p className="text-[10px] font-black tracking-[0.08em] uppercase">
          Máy nghe
        </p>
        {supported && (status === 'connecting' || status === 'listening') ? (
          <span className="ml-auto inline-flex items-center gap-1 text-[9px] font-black tracking-[0.08em] text-muted-foreground uppercase">
            <span
              aria-hidden="true"
              className={cn(
                'size-1.5 rounded-full',
                status === 'connecting'
                  ? 'bg-muted-foreground'
                  : 'animate-pulse bg-primary',
              )}
            />
            {status === 'connecting' ? 'Kết nối' : 'Trực tiếp'}
          </span>
        ) : null}
      </div>

      {!supported ? (
        <p
          className="mt-1 text-[11px] leading-snug font-bold text-muted-foreground"
          role="status"
        >
          {LIVE_TRANSCRIPT_UNSUPPORTED_COPY}
        </p>
      ) : (
        <>
          {hasText ? (
            <div
              aria-live="polite"
              className="mt-1 max-h-14 overflow-y-auto overscroll-contain text-[12px] leading-snug font-bold"
              ref={scrollRef}
            >
              <span>{finals.join(' ')}</span>
              {interim ? (
                <span
                  className={cn(
                    'text-muted-foreground italic',
                    finals.length > 0 && 'ml-1',
                  )}
                >
                  {interim}
                </span>
              ) : null}
            </div>
          ) : null}

          {statusLabel !== null ? (
            <p
              aria-live="polite"
              className={cn(
                'text-[11px] leading-snug font-bold',
                status === 'error'
                  ? 'text-destructive'
                  : 'text-muted-foreground',
              )}
              role={status === 'error' ? 'alert' : 'status'}
            >
              {statusLabel}
            </p>
          ) : null}

          {status === 'error' && hasText ? (
            <p
              className="mt-0.5 text-[10px] leading-snug font-bold text-destructive"
              role="alert"
            >
              {error ?? EMPTY_TEXT}
            </p>
          ) : null}
        </>
      )}
    </div>
  );
}
