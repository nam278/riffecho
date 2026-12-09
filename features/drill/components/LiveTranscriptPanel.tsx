import { useEffect, useRef } from 'react';

import type { LiveTranscriptStatus } from '@/features/drill/hooks/useLiveTranscript';
import { cn } from '@/lib/utils';

export type LiveTranscriptPanelProps = {
  status: LiveTranscriptStatus;
  interim: string;
  finals: string[];
  text: string;
  error: string | null;
};

const EMPTY_TEXT = 'Chưa nghe được từ tiếng Anh nào.';

/**
 * Compact **Máy nghe** block inside Luyện: exactly what the selected engine
 * heard. The panel itself is raw transcript — never a score, percentage or
 * target comparison; after the learner presses Kiểm tra the card renders the
 * shared word diff separately. It line-clamps/scrolls so the primary
 * record/check actions stay on screen. Engine readiness hints and the
 * disclosure live in the card around it.
 */
export function LiveTranscriptPanel({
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

  const statusLabel =
    status === 'connecting'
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
        {status === 'connecting' || status === 'listening' ? (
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
            status === 'error' ? 'text-destructive' : 'text-muted-foreground',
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
    </div>
  );
}
