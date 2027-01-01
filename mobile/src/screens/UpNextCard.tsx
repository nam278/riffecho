/**
 * The end card of **Tự chuyển video** (mobile spec §6.3): a dark layer over
 * the last frame with the next title, the seconds left, **Phát ngay** and
 * **Huỷ**. It covers the video frame, which can be tiny on a small window:
 * about 166×94 on a phone in landscape. Below 260px wide the buttons tighten
 * and the text moves left of the corner, where the fullscreen button is;
 * below 200px the buttons show their icons only. The seconds are not
 * announced; the Player says the card once.
 */
import { Play, X } from 'lucide-react';

import { Button } from '@riff/components/ui/button';

import type { UpNext } from '@/state/use-auto-next';

export function UpNextCard({
  card,
  onPlayNow,
  onCancel,
}: {
  card: UpNext;
  onPlayNow: () => void;
  onCancel: () => void;
}) {
  return (
    <div
      aria-label="Video tiếp theo"
      className="video-scrim absolute inset-0 z-[15] flex flex-col items-center justify-center gap-0.5 overflow-hidden px-3 text-center @max-[260px]:pr-14 @max-[260px]:pl-1"
      data-up-next=""
      role="group"
    >
      <p className="px-11 text-xs leading-tight font-bold @max-[260px]:px-0">
        {card.phase === 'counting'
          ? `Phát sau ${card.seconds} giây`
          : card.phase === 'opening'
            ? 'Đang mở…'
            : 'Đang tìm video tiếp theo…'}
      </p>
      {card.phase === 'finding' ? null : (
        <p className="line-clamp-2 max-w-full px-11 text-sm leading-tight font-black break-words landscape:line-clamp-1 @max-[260px]:px-0">
          {card.title}
        </p>
      )}
      <div className="mt-1 flex max-w-full items-center justify-center gap-2 @max-[260px]:gap-1">
        {card.phase === 'counting' ? (
          <Button
            className="min-h-11 min-w-11 px-3 font-bold @max-[260px]:px-2"
            onClick={onPlayNow}
            type="button"
          >
            <Play
              aria-hidden="true"
              className="size-4 fill-current @max-[260px]:hidden @max-[200px]:block"
            />
            <span className="@max-[200px]:sr-only">Phát ngay</span>
          </Button>
        ) : null}
        <Button
          className="min-h-11 min-w-11 px-3 font-bold text-foreground @max-[260px]:px-2"
          onClick={onCancel}
          type="button"
          variant="outline"
        >
          <X
            aria-hidden="true"
            className="size-4 @max-[260px]:hidden @max-[200px]:block"
          />
          <span className="@max-[200px]:sr-only">Huỷ</span>
        </Button>
      </div>
    </div>
  );
}
