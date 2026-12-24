/**
 * The queue (**Phát tiếp theo**, mobile spec §6.3) in the order it plays:
 * each video with up, down and remove, and **Xoá hết** after one question.
 * Content only, so whoever shows it chooses the surface. The focus stays with
 * what was pressed, or goes to the neighbour of what left.
 */
import { useLayoutEffect, useRef, useState } from 'react';

import { ArrowDown, ArrowUp, Trash2 } from 'lucide-react';

import { Button } from '@riff/components/ui/button';

import { ROW_CARD, ROW_TAP } from '@/screens/card-row';
import { SECTION_TITLE } from '@/screens/SearchResults';
import { useQueued, type PlayQueue } from '@/state/play-queue';
import type { YoutubeSearchItem } from '@/state/youtube-search';

/** A control to focus once the list is drawn again. */
type Target = 'clear' | 'keep' | `${'up' | 'down' | 'remove'}:${string}`;

const ICON_BUTTON = 'size-11 shrink-0 aria-disabled:opacity-40';

export function QueuePanel({
  queue,
  onAnnounce,
  onPlay,
  titled = true,
}: {
  queue: PlayQueue;
  onAnnounce: (text: string) => void;
  onPlay: (video: YoutubeSearchItem) => void;
  /** False where the name of the sheet says it already. */
  titled?: boolean;
}) {
  const videos = useQueued(queue);
  const [confirming, setConfirming] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const focusRef = useRef<Target | null>(null);
  // A moved row can drop the focus, a removed one always does.
  useLayoutEffect(() => {
    const target = focusRef.current;
    if (target === null) return;
    focusRef.current = null;
    rootRef.current
      ?.querySelector<HTMLElement>(`[data-queue-control="${target}"]`)
      ?.focus();
  });

  const move = (videoId: string, title: string, step: -1 | 1) => {
    const before = queue.items();
    queue.move(videoId, step);
    if (queue.items() === before) return;
    focusRef.current = `${step < 0 ? 'up' : 'down'}:${videoId}`;
    const place =
      queue.items().findIndex((video) => video.videoId === videoId) + 1;
    onAnnounce(
      `Đã chuyển “${title}” ${step < 0 ? 'lên' : 'xuống'} vị trí ${place}/${queue.items().length}.`,
    );
  };
  const remove = (videoId: string, title: string, index: number) => {
    queue.remove(videoId);
    const rest = queue.items();
    const neighbour = rest[Math.min(index, rest.length - 1)];
    if (neighbour) focusRef.current = `remove:${neighbour.videoId}`;
    onAnnounce(`Đã bỏ “${title}” khỏi hàng chờ.`);
  };

  return (
    <div className="flex flex-col gap-2" data-queue="" ref={rootRef}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        {/* The question takes the heading's place: on a small screen with
            large text its buttons would end up under the tab bar. */}
        <h2 className={confirming || !titled ? 'sr-only' : SECTION_TITLE}>
          Hàng chờ · {videos.length}
        </h2>
        {confirming ? (
          <div className="flex flex-wrap items-center justify-end gap-2">
            <p className="text-sm font-bold text-destructive">
              Xoá hết hàng chờ?
            </p>
            {/* The two answers stay side by side when the line wraps. */}
            <span className="flex gap-2">
              <Button
                aria-label="Xác nhận xoá hết hàng chờ"
                className="min-h-11 px-3 text-sm font-bold"
                onClick={() => {
                  queue.clear();
                  onAnnounce('Đã xoá hết hàng chờ.');
                }}
                type="button"
                variant="destructive"
              >
                Xoá hết
              </Button>
              <Button
                className="min-h-11 px-3 text-sm font-bold"
                data-queue-control="keep"
                onClick={() => {
                  focusRef.current = 'clear';
                  setConfirming(false);
                }}
                type="button"
                variant="outline"
              >
                Giữ lại
              </Button>
            </span>
          </div>
        ) : (
          <Button
            className="ml-auto min-h-11 px-3 text-sm font-bold"
            data-queue-control="clear"
            onClick={() => {
              focusRef.current = 'keep';
              setConfirming(true);
            }}
            type="button"
            variant="ghost"
          >
            Xoá hết
          </Button>
        )}
      </div>
      <ol aria-label="Hàng chờ" className="flex flex-col gap-2">
        {videos.map((video, index) => (
          <li key={video.videoId}>
            <div className={`${ROW_CARD} flex flex-wrap items-center gap-2 p-2`}>
              <span
                aria-hidden="true"
                className="w-5 shrink-0 text-center font-mono text-xs font-bold text-muted-foreground tabular-nums"
              >
                {index + 1}
              </span>
              <button
                aria-label={`Phát ngay: ${video.title}`}
                className={`${ROW_TAP} p-0`}
                onClick={() => onPlay(video)}
                type="button"
              >
                {video.thumbnailUrl !== '' ? (
                  <img
                    alt=""
                    className="aspect-video w-[min(5rem,20vw)] shrink-0 rounded-md bg-muted object-cover"
                    loading="lazy"
                    src={video.thumbnailUrl}
                  />
                ) : null}
                <span className="min-w-0 flex-1">
                  <span
                    className="line-clamp-2 text-sm leading-snug font-bold break-words"
                    data-queue-title=""
                  >
                    {video.title}
                  </span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {[video.channel, video.durationText]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </span>
              </button>
              {/* A row of their own unless the screen is wide. */}
              <span className="flex w-full justify-end gap-2 landscape:ml-auto landscape:w-auto">
                <Button
                  aria-disabled={index === 0 || undefined}
                  aria-label={`Chuyển lên: ${video.title}`}
                  className={ICON_BUTTON}
                  data-queue-control={`up:${video.videoId}`}
                  onClick={() => move(video.videoId, video.title, -1)}
                  size="icon"
                  type="button"
                  variant="outline"
                >
                  <ArrowUp aria-hidden="true" className="size-5" />
                </Button>
                <Button
                  aria-disabled={index === videos.length - 1 || undefined}
                  aria-label={`Chuyển xuống: ${video.title}`}
                  className={ICON_BUTTON}
                  data-queue-control={`down:${video.videoId}`}
                  onClick={() => move(video.videoId, video.title, 1)}
                  size="icon"
                  type="button"
                  variant="outline"
                >
                  <ArrowDown aria-hidden="true" className="size-5" />
                </Button>
                <Button
                  aria-label={`Bỏ khỏi hàng chờ: ${video.title}`}
                  className={`${ICON_BUTTON} text-muted-foreground`}
                  data-queue-control={`remove:${video.videoId}`}
                  onClick={() => remove(video.videoId, video.title, index)}
                  size="icon"
                  type="button"
                  variant="ghost"
                >
                  <Trash2 aria-hidden="true" className="size-5" />
                </Button>
              </span>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
