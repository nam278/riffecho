/**
 * Dịch sheet (#181, mobile spec §6.8): the current sentence, its VI
 * translation, the effective source + status, retry, and clearing this
 * video's VI cache. Same bottom-sheet pattern as the Journey sheets
 * (focus lands on Close, Escape dismisses, focus returns to the Dịch
 * button that opened it). Rendered only from Xem — practice modes
 * never reach it, so a dictation answer cannot leak through VI.
 */
import { useEffect, useRef, useState, type RefObject } from 'react';

import { X } from 'lucide-react';

import { Badge } from '@riff/components/ui/badge';
import { Button } from '@riff/components/ui/button';

import { useBackDismiss } from '@/app/use-back';
import type { ViStatusCopy } from '@/state/translation-view';

type TranslationSheetProps = {
  onClose: () => void;
  onRetry: () => void;
  /** Resolves `false` when the removal failed (shown, not swallowed). */
  onClearVideoCache: () => Promise<boolean>;
  triggerRef: RefObject<HTMLElement | null>;
  enText: string | null;
  viText: string | null;
  copy: ViStatusCopy;
  /** Whether the Dịch sheet's cache-clear applies (YouTube route). */
  canClearCache: boolean;
};

export function TranslationSheet({
  onClose,
  onRetry,
  onClearVideoCache,
  triggerRef,
  enText,
  viText,
  copy,
  canClearCache,
}: TranslationSheetProps) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearBusy, setClearBusy] = useState(false);
  const [clearLine, setClearLine] = useState<{
    kind: 'success' | 'error';
    text: string;
  } | null>(null);

  useBackDismiss(true, onClose);

  useEffect(() => {
    closeRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      triggerRef.current?.focus();
    };
    // Mount-only: the sheet mounts when opened and unmounts on close.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const clearCache = async () => {
    if (clearBusy) return;
    setClearBusy(true);
    try {
      const cleared = await onClearVideoCache();
      if (cleared) {
        setConfirmClear(false);
        setClearLine({
          kind: 'success',
          text: 'Đã xoá cache bản dịch của video này.',
        });
      } else {
        setClearLine({
          kind: 'error',
          text: 'Không xoá được cache bản dịch của video này. Thử lại sau ít phút.',
        });
      }
    } finally {
      setClearBusy(false);
    }
  };

  return (
    <div
      aria-labelledby="translation-sheet-title"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-end justify-center"
      role="dialog"
    >
      <button
        aria-hidden="true"
        className="absolute inset-0 bg-foreground/40"
        onClick={onClose}
        tabIndex={-1}
        type="button"
      />
      <div className="relative max-h-[85dvh] w-full max-w-[560px] overflow-y-auto rounded-t-2xl border-2 border-b-0 border-foreground bg-card p-4 pb-[max(1rem,env(safe-area-inset-bottom),var(--safe-area-inset-bottom,0px))]">
        <div
          aria-hidden="true"
          className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-foreground/30"
        />
        <button
          aria-label="Đóng"
          className="absolute top-2 right-2 grid min-h-11 min-w-11 place-items-center rounded-md"
          onClick={onClose}
          ref={closeRef}
          type="button"
        >
          <X aria-hidden="true" className="size-5" />
        </button>
        <p
          className="pr-12 text-base leading-snug font-black"
          id="translation-sheet-title"
        >
          Bản dịch
        </p>

        <div className="mt-3 flex flex-col gap-1.5">
          <span className="text-[11px] font-black tracking-[0.08em] text-muted-foreground uppercase">
            Câu tiếng Anh
          </span>
          <p className="text-sm leading-snug font-bold">
            {enText ?? 'Chưa có câu đang phát.'}
          </p>
        </div>

        <div className="mt-3 flex flex-col gap-1.5">
          <span className="text-[11px] font-black tracking-[0.08em] text-muted-foreground uppercase">
            Bản dịch
          </span>
          {viText !== null ? (
            <p className="text-sm leading-snug font-bold">{viText}</p>
          ) : (
            <p className="text-sm leading-snug font-bold text-muted-foreground" role="status">
              {copy.hint ?? 'Chưa có bản dịch.'}
            </p>
          )}
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          {copy.label.length > 0 ? (
            <Badge
              className="border-2 border-foreground bg-secondary text-[10px] font-black text-secondary-foreground"
              variant="secondary"
            >
              {copy.label}
            </Badge>
          ) : null}
          {viText !== null && copy.hint !== null ? (
            <span className="min-w-0 flex-1 text-[11px] leading-snug font-bold text-muted-foreground">
              {copy.hint}
            </span>
          ) : null}
        </div>

        {clearLine !== null ? (
          <p
            className={`mt-2 text-xs leading-snug font-black ${
              clearLine.kind === 'success'
                ? 'text-primary'
                : 'text-destructive'
            }`}
            role="status"
          >
            {clearLine.text}
          </p>
        ) : null}

        <div className="mt-4 flex flex-col gap-2">
          {copy.canRetry ? (
            <Button
              className="min-h-11 w-full px-3"
              onClick={onRetry}
              type="button"
              variant="outline"
            >
              Thử lại
            </Button>
          ) : null}
          {canClearCache ? (
            confirmClear ? (
              <div className="flex flex-col gap-2" role="alert">
                <p className="text-sm leading-snug font-bold">
                  Xoá cache bản dịch của video này? Bản dịch sẽ được tải lại
                  từ YouTube khi cần.
                </p>
                <div className="flex gap-2">
                  <Button
                    className="min-h-11 flex-1 bg-destructive/10 px-3 text-destructive"
                    disabled={clearBusy}
                    onClick={() => void clearCache()}
                    type="button"
                    variant="ghost"
                  >
                    Xoá cache
                  </Button>
                  <Button
                    className="min-h-11 flex-1 px-3"
                    disabled={clearBusy}
                    onClick={() => setConfirmClear(false)}
                    type="button"
                    variant="outline"
                  >
                    Huỷ
                  </Button>
                </div>
              </div>
            ) : (
              <Button
                className="min-h-11 w-full bg-destructive/10 px-3 text-destructive"
                disabled={clearBusy}
                onClick={() => setConfirmClear(true)}
                type="button"
                variant="ghost"
              >
                Xoá cache video này
              </Button>
            )
          ) : null}
        </div>
      </div>
    </div>
  );
}
