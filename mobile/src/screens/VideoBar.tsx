/**
 * The bar under the video (mobile spec §6.3, owner 2026-12-24): the previous
 * video, the list or queue it belongs to (a tap shows it), and the next one.
 */
import { useState } from 'react';

import { ChevronUp, SkipBack, SkipForward } from 'lucide-react';

import { Button } from '@riff/components/ui/button';

import type { Step, VideoBarInfo } from '@/state/step-video';

// 44px whatever the text size, so large text leaves room for the place.
const STEP_BUTTON = 'size-[44px] shrink-0 self-center aria-disabled:opacity-50';

const END_COPY: Record<Step, string> = {
  previous: 'Không còn video trước đó.',
  next: 'Không còn video kế tiếp.',
};

export function VideoBar({
  info,
  busy,
  failed,
  ended,
  onStep,
  onList,
  videoId,
}: {
  info: VideoBarInfo;
  busy: boolean;
  failed: string | null;
  /** Ways that turned out to have no video. */
  ended: readonly Step[];
  onStep: (step: Step) => void;
  onList: () => void;
  videoId: string;
}) {
  const queue = info.kind === 'queue';
  const line = busy ? 'Đang chuyển…' : info.place;
  const label = [queue ? '' : info.name, info.place].filter(Boolean).join(', ');
  const can = (step: Step) => info[step] && !ended.includes(step);
  // The way last tapped, on which video: said once if it has no more.
  const [tapped, setTapped] = useState<{ way: Step; on: string } | null>(null);
  const none = tapped?.on === videoId && !can(tapped.way) ? tapped.way : null;
  const status = busy
    ? 'Đang chuyển video…'
    : (failed ?? (none ? END_COPY[none] : ''));
  // `aria-disabled`, not `disabled`: the focus stays.
  const stepButton = (step: Step, name: string, Icon: typeof SkipBack) => (
    <Button
      aria-disabled={busy || !can(step) || undefined}
      aria-label={name}
      className={STEP_BUTTON}
      onClick={() => {
        if (busy || !can(step)) return;
        setTapped({ way: step, on: videoId });
        onStep(step);
      }}
      size="icon"
      type="button"
      variant="outline"
    >
      <Icon aria-hidden="true" className="size-5" />
    </Button>
  );
  return (
    <nav
      aria-label="Chuyển video"
      className="flex shrink-0 items-stretch gap-2 px-4 pt-2"
      data-video-bar=""
    >
      {stepButton('previous', 'Video trước', SkipBack)}
      <Button
        aria-haspopup="dialog"
        aria-label={`${queue ? 'Mở hàng chờ' : 'Mở danh sách'}: ${label}`}
        className="h-auto min-h-11 min-w-0 flex-1 justify-between gap-2 px-2 py-1 text-left whitespace-normal min-[360px]:px-3"
        data-bar-list=""
        onClick={() => {
          setTapped(null);
          onList();
        }}
        type="button"
        variant="outline"
      >
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm leading-tight font-bold">
            {info.name}
          </span>
          {failed !== null && !busy ? (
            // Heard from the status line below.
            <span
              aria-hidden="true"
              className="block text-xs leading-tight font-bold text-destructive"
              data-bar-failed=""
            >
              {failed}
            </span>
          ) : line !== '' ? (
            <span className="block truncate text-xs leading-tight font-bold text-muted-foreground tabular-nums">
              {line}
            </span>
          ) : null}
        </span>
        <ChevronUp
          aria-hidden="true"
          className="hidden size-4 shrink-0 min-[360px]:block"
        />
      </Button>
      {stepButton('next', 'Video kế tiếp', SkipForward)}
      <p className="sr-only" role="status">
        {status}
      </p>
    </nav>
  );
}
