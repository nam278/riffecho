/**
 * The end card of **Tự chuyển video** (mobile spec §6.3): a dark layer over
 * the last frame with the next title, the seconds left, **Phát ngay** and
 * **Huỷ**. It has to fit a 24dvh video in landscape, so the title keeps one
 * line there. The text stays clear of the corner, where the fullscreen button
 * is. The seconds are not announced; the Player says the card once.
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
      className="video-scrim absolute inset-0 z-[15] flex flex-col items-center justify-center gap-0.5 overflow-hidden px-3 text-center"
      data-up-next=""
      role="group"
    >
      <p className="px-11 text-xs leading-tight font-bold">
        {card.phase === 'counting'
          ? `Phát sau ${card.seconds} giây`
          : card.phase === 'opening'
            ? 'Đang mở…'
            : 'Đang tìm video tiếp theo…'}
      </p>
      {card.phase === 'finding' ? null : (
        <p className="line-clamp-2 max-w-full px-11 text-sm leading-tight font-black break-words landscape:line-clamp-1">
          {card.title}
        </p>
      )}
      <div className="mt-1 flex max-w-full items-center justify-center gap-2">
        {card.phase === 'counting' ? (
          <Button
            className="min-h-11 min-w-11 px-3 font-bold"
            onClick={onPlayNow}
            type="button"
          >
            <Play aria-hidden="true" className="size-4 fill-current" />
            Phát ngay
          </Button>
        ) : null}
        <Button
          className="min-h-11 min-w-11 px-3 font-bold text-foreground"
          onClick={onCancel}
          type="button"
          variant="outline"
        >
          <X aria-hidden="true" className="size-4" />
          Huỷ
        </Button>
      </div>
    </div>
  );
}
