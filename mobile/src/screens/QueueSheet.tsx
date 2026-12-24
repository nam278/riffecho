/**
 * The queue alone in the shared bottom sheet (mobile spec §6.3): from the bar
 * on Home, and under a lone video in the Player.
 */
import { useState } from 'react';

import { BottomSheet } from '@/app/BottomSheet';
import { ClearQueueButton, QueuePanel } from '@/screens/QueuePanel';
import { useQueued, type PlayQueue } from '@/state/play-queue';
import type { YoutubeSearchItem } from '@/state/youtube-search';

export function QueueSheet({
  queue,
  onPlay,
  onClose,
  returnFocus,
}: {
  queue: PlayQueue;
  /** A tapped video: the sheet closes first. */
  onPlay: (video: YoutubeSearchItem) => void;
  onClose: () => void;
  returnFocus: () => HTMLElement | null | undefined;
}) {
  const count = useQueued(queue).length;
  const [said, setSaid] = useState('');
  const [asked, setAsked] = useState(false);
  return (
    <BottomSheet
      action={
        count > 0 && !asked ? (
          <ClearQueueButton
            // Narrower on a small phone, so the title stays on one line.
            className="shrink-0 px-1 text-xs min-[360px]:px-3 min-[360px]:text-sm"
            onClick={() => setAsked(true)}
          />
        ) : undefined
      }
      onClose={onClose}
      returnFocus={returnFocus}
      title={`Hàng chờ · ${count}`}
    >
      {(close) => (
        <div className="flex flex-col gap-3">
          <p className="sr-only" data-queue-announcement="" role="status">
            {said}
          </p>
          <QueuePanel
            emptyText="Hàng chờ trống."
            held={{ asked, setAsked }}
            onAnnounce={setSaid}
            onPlay={(video) => {
              close();
              onPlay(video);
            }}
            queue={queue}
            titled={false}
          />
        </div>
      )}
    </BottomSheet>
  );
}
