/**
 * The queue (mobile spec §6.3) in the order it plays, one video a line: tap to
 * play now, **Đưa lên đầu**, **Bỏ**, and **Xoá hết** after one question.
 * Content only, so whoever shows it chooses the surface. The focus stays with
 * what was pressed, or goes to the neighbour of what left.
 */
import { useLayoutEffect, useRef, useState } from 'react';

import { ArrowUpToLine, Trash2 } from 'lucide-react';

import { Button } from '@riff/components/ui/button';

import { ROW_CARD, ROW_TAP } from '@/screens/card-row';
import { SECTION_TITLE } from '@/screens/SearchResults';
import { useQueued, type PlayQueue } from '@/state/play-queue';
import type { YoutubeSearchItem } from '@/state/youtube-search';

/** A control to focus once the list is drawn again. */
type Target = 'clear' | 'keep' | `remove:${string}`;

// 44px whatever the text size, so large text leaves room for the title.
const ICON_BUTTON = 'size-[44px] shrink-0';

/** **Xoá hết**: it asks first. */
export function ClearQueueButton({
  className = '',
  onClick,
}: {
  className?: string;
  onClick: () => void;
}) {
  return (
    <Button
      className={`min-h-11 px-3 text-sm font-bold ${className}`}
      data-queue-control="clear"
      onClick={onClick}
      type="button"
      variant="ghost"
    >
      Xoá hết
    </Button>
  );
}

export function QueuePanel({
  queue,
  onAnnounce,
  onPlay,
  titled = true,
  emptyText,
  held,
}: {
  queue: PlayQueue;
  onAnnounce: (text: string) => void;
  onPlay: (video: YoutubeSearchItem) => void;
  /** False where the name of the sheet says it already. */
  titled?: boolean;
  /** Shown once nothing is queued; without it nothing is. */
  emptyText?: string;
  /**
   * For whoever draws **Xoá hết** elsewhere, marked
   * `data-queue-control="clear"`: whether the question is up.
   */
  held?: { asked: boolean; setAsked: (asked: boolean) => void };
}) {
  const videos = useQueued(queue);
  const [askedHere, setAskedHere] = useState(false);
  const confirming = held ? held.asked : askedHere;
  const setConfirming = held ? held.setAsked : setAskedHere;
  const rootRef = useRef<HTMLDivElement>(null);
  const focusRef = useRef<Target | null>(null);
  // The question takes the focus, on the answer that changes nothing.
  const askedRef = useRef(confirming);
  useLayoutEffect(() => {
    if (confirming && !askedRef.current) focusRef.current = 'keep';
    askedRef.current = confirming;
  }, [confirming]);
  // A moved row can drop the focus, a removed one always does.
  useLayoutEffect(() => {
    const target = focusRef.current;
    if (target === null) return;
    focusRef.current = null;
    (rootRef.current?.closest('[role="dialog"]') ?? rootRef.current)
      ?.querySelector<HTMLElement>(`[data-queue-control="${target}"]`)
      ?.focus();
  });
  // The last one gone takes its controls along: the focus stays in the sheet.
  const countRef = useRef(videos.length);
  useLayoutEffect(() => {
    const before = countRef.current;
    countRef.current = videos.length;
    if (videos.length > 0 || before === 0) return;
    if (document.activeElement !== document.body) return;
    document
      .querySelector<HTMLElement>('[role="dialog"] button[aria-label="Đóng"]')
      ?.focus();
  }, [videos.length]);

  const toFront = (videoId: string, title: string) => {
    queue.toFront(videoId);
    // Its button left with the move.
    focusRef.current = `remove:${videoId}`;
    onAnnounce(`Đã đưa “${title}” lên đầu hàng chờ.`);
  };
  const remove = (videoId: string, title: string, index: number) => {
    queue.remove(videoId);
    const rest = queue.items();
    const neighbour = rest[Math.min(index, rest.length - 1)];
    if (neighbour) focusRef.current = `remove:${neighbour.videoId}`;
    onAnnounce(`Đã bỏ “${title}” khỏi hàng chờ.`);
  };

  if (videos.length === 0) {
    return emptyText ? (
      <p className="text-sm text-muted-foreground">{emptyText}</p>
    ) : null;
  }

  return (
    <div className="flex flex-col gap-2" data-queue="" ref={rootRef}>
      <div
        className={
          // With the name and the button drawn elsewhere, nothing is here.
          held && !titled && !confirming
            ? 'sr-only'
            : 'flex flex-wrap items-center justify-between gap-2'
        }
      >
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
                  // A queue filled anew is not asked about.
                  setConfirming(false);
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
        ) : held ? null : (
          <ClearQueueButton
            className="ml-auto"
            onClick={() => setConfirming(true)}
          />
        )}
      </div>
      <ol aria-label="Hàng chờ" className="flex flex-col gap-2">
        {videos.map((video, index) => (
          <li key={video.videoId}>
            <div className={`${ROW_CARD} flex items-center gap-1 p-1.5`}>
              <button
                aria-label={`Phát ngay: ${video.title}`}
                className={`${ROW_TAP} p-0`}
                onClick={() => onPlay(video)}
                type="button"
              >
                {video.thumbnailUrl !== '' ? (
                  <img
                    alt=""
                    className="aspect-video w-[min(5rem,18vw)] shrink-0 rounded-md bg-muted object-cover"
                    loading="lazy"
                    src={video.thumbnailUrl}
                  />
                ) : null}
                <span className="min-w-0 flex-1">
                  {index === 0 ? (
                    <span className="mb-0.5 inline-block rounded bg-primary px-1 text-[0.6875rem] leading-4 font-bold text-primary-foreground">
                      Phát kế tiếp
                    </span>
                  ) : null}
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
              {index > 0 ? (
                <Button
                  aria-label={`Đưa lên đầu: ${video.title}`}
                  className={ICON_BUTTON}
                  onClick={() => toFront(video.videoId, video.title)}
                  size="icon"
                  type="button"
                  variant="outline"
                >
                  <ArrowUpToLine aria-hidden="true" className="size-5" />
                </Button>
              ) : null}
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
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
