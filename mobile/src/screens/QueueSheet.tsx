/**
 * The queue alone in the shared bottom sheet (mobile spec §6.3): from the bar
 * on Home, and under a lone video in the Player.
 */
import { useState } from 'react';

import { BottomSheet } from '@/app/BottomSheet';
import { QueuePanel } from '@/screens/QueuePanel';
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
  return (
    <BottomSheet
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
