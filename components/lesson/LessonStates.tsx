/** Waiting and failure of a lesson request, the same in both apps. */
import { Loader2, RefreshCw, Settings2, Square, TriangleAlert } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

import type { LessonSize } from './LessonCards';

/** A full-width button of the tab, under or instead of the lesson. */
export const lessonButton = (size: LessonSize) =>
  cn(
    'h-auto w-full py-1.5 font-black whitespace-normal',
    size === 'touch' ? 'min-h-11 text-sm' : 'min-h-8 text-xs',
  );

export function LessonLoading({
  size,
  onStop,
}: {
  size: LessonSize;
  onStop: () => void;
}) {
  return (
    <div className="comic-panel flex flex-col items-center gap-1 rounded-lg border-2 border-foreground bg-card p-3 text-center">
      <Loader2
        aria-hidden="true"
        className="size-5 animate-spin motion-reduce:animate-none"
      />
      <p className="text-sm font-black">Đang soạn bài</p>
      <p className="text-[11px] font-bold text-muted-foreground">
        Có thể mất tới một phút
      </p>
      <Button
        className={cn(lessonButton(size), 'mt-1')}
        data-lesson-focus="stop"
        onClick={onStop}
        type="button"
        variant="outline"
      >
        <Square aria-hidden="true" />
        Dừng
      </Button>
    </div>
  );
}

export function LessonFailureNote({
  message,
  size,
  onRetry,
  onOpenSettings,
}: {
  message: string;
  size: LessonSize;
  onRetry: () => void;
  /** Absent when the settings cannot help. */
  onOpenSettings?: () => void;
}) {
  return (
    <div className="flex flex-col gap-2 rounded-lg border-2 border-destructive bg-card p-2.5">
      <p className="flex gap-2 text-[13px] leading-snug font-bold">
        <TriangleAlert
          aria-hidden="true"
          className="mt-0.5 size-4 shrink-0 text-destructive"
        />
        {message}
      </p>
      <Button
        className={lessonButton(size)}
        data-lesson-focus="retry"
        onClick={onRetry}
        type="button"
        variant="outline"
      >
        <RefreshCw aria-hidden="true" />
        Thử lại
      </Button>
      {onOpenSettings ? (
        <Button
          className={lessonButton(size)}
          onClick={onOpenSettings}
          type="button"
          variant="outline"
        >
          <Settings2 aria-hidden="true" />
          Cài đặt Mẫu câu
        </Button>
      ) : null}
    </div>
  );
}
