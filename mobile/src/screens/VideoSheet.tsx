/**
 * The sheet behind the bar under the video (mobile spec §6.3, owner
 * 2026-12-24): the queue, then the list being studied with **Tự chuyển
 * video** on its heading line. A tapped video plays and the sheet closes.
 * A lone video has the queue alone.
 */
import { useId, useLayoutEffect, useRef, useState } from 'react';

import { Switch } from '@riff/components/ui/switch';

import { BottomSheet } from '@/app/BottomSheet';
import { ListMore, ListWaiting } from '@/screens/ListStatus';
import { QueuePanel } from '@/screens/QueuePanel';
import { QueueSheet } from '@/screens/QueueSheet';
import { scrollToCurrentRow } from '@/screens/scroll-to-row';
import { SECTION_TITLE } from '@/screens/SearchResults';
import { VideoList } from '@/screens/YoutubeCards';
import {
  fromList,
  fromQueue,
  listRef,
  type AutoNextSession,
  type NextVideo,
} from '@/state/next-video';
import { MAX_QUEUE, useQueued } from '@/state/play-queue';
import { useSheetList } from '@/state/use-sheet-list';
import type { VideoSource } from '@/state/video-source';
import type { YoutubeSearchItem } from '@/state/youtube-search';

const COPY = {
  channel: {
    section: 'Video mới nhất',
    heading: 'Mới nhất',
    loading: 'Đang tải video…',
    missing: 'Không tìm thấy kênh này.',
    error: 'Không tải được video của kênh.',
  },
  playlist: {
    section: 'Video trong playlist',
    // Short, so the switch shares its line.
    heading: 'Playlist',
    loading: 'Đang tải playlist…',
    missing: 'Playlist này riêng tư hoặc không còn nữa.',
    error: 'Không tải được playlist.',
  },
};

export function VideoSheet({
  name,
  place,
  session,
  videoId,
  source,
  autoNext,
  onAutoNext,
  onPick,
  onStay,
  onClose,
  returnFocus,
}: {
  /** As on the bar. */
  name: string;
  place: string;
  session: AutoNextSession;
  videoId: string;
  source: VideoSource | undefined;
  autoNext: boolean;
  onAutoNext: (on: boolean) => void;
  onPick: (next: NextVideo) => void;
  /** The video already playing was tapped. */
  onStay: () => void;
  onClose: () => void;
  returnFocus: () => HTMLElement | null | undefined;
}) {
  // A queued video is in no list: the one the queue started from is shown.
  const listed = source?.kind === 'queue' ? source.after?.source : source;
  const { status, list, more, retry, readMore } = useSheetList(session, listed);
  const queued = useQueued(session.queue);
  const [said, setSaid] = useState('');
  const switchId = useId();
  const [fullFor, setFullFor] = useState<string | null>(null);
  const listRefElement = useRef<HTMLElement | null>(null);
  const copy = listed && COPY[listed.kind];
  // Once, when the list is first there; with a queue the sheet opens at it.
  const shownRef = useRef(false);
  useLayoutEffect(() => {
    const section = listRefElement.current;
    if (status !== 'ready' || shownRef.current || section === null) return;
    shownRef.current = true;
    if (session.queue.items().length === 0) scrollToCurrentRow(section);
  }, [session, status]);

  const rows = (list?.videos ?? []).map((video) =>
    // The list's own channel is named by the list.
    video.channel === list?.channel ? { ...video, channel: '' } : video,
  );
  const toggle = (item: YoutubeSearchItem) => {
    const done = session.queue.toggle({
      ...item,
      channel: item.channel || (list?.channel ?? ''),
    });
    setFullFor(done === 'full' ? item.videoId : null);
    setSaid(
      done === 'full'
        ? `Hàng chờ đã đủ ${MAX_QUEUE} video.`
        : done === 'removed'
          ? `Đã bỏ “${item.title}” khỏi hàng chờ.`
          : `Đã thêm “${item.title}” vào hàng chờ.`,
    );
  };

  if (listed === undefined || !copy) {
    return (
      <QueueSheet
        onClose={onClose}
        onPlay={(video) => onPick(fromQueue(video, { videoId, source }))}
        queue={session.queue}
        returnFocus={returnFocus}
      />
    );
  }

  return (
    <BottomSheet
      fixed={
        place !== '' ? (
          <p className="text-xs font-bold text-muted-foreground tabular-nums">
            {place}
          </p>
        ) : undefined
      }
      onClose={onClose}
      returnFocus={returnFocus}
      title={name}
    >
      {(close) => (
        <div className="flex flex-col gap-3">
          <p className="sr-only" data-queue-announcement="" role="status">
            {said}
          </p>
          <QueuePanel
            onAnnounce={setSaid}
            onPlay={(video) => {
              close();
              onPick(fromQueue(video, { videoId, source }));
            }}
            queue={session.queue}
          />
          <section
            aria-label={copy.section}
            className="flex flex-col gap-2"
            data-sheet-list=""
            ref={listRefElement}
          >
            <div>
              {/* The switch governs this list only. */}
              <div className="flex flex-wrap items-center justify-between gap-x-3">
                <h3 className={SECTION_TITLE}>{copy.heading}</h3>
                <span className="ml-auto flex min-h-11 items-center gap-2">
                  {/* Beside the switch, not around it: one tap, one turn. */}
                  <label
                    className="flex min-h-11 items-center text-sm font-black"
                    htmlFor={switchId}
                  >
                    Tự chuyển video
                  </label>
                  <Switch
                    aria-label="Tự chuyển video"
                    id={switchId}
                    checked={autoNext}
                    className="after:right-0 motion-reduce:transition-none data-unchecked:border-foreground/40 data-unchecked:bg-muted dark:data-unchecked:bg-muted [&>[data-slot=switch-thumb]]:data-unchecked:bg-muted-foreground! data-[size=default]:h-7 data-[size=default]:w-12 [&>[data-slot=switch-thumb]]:size-6! [&>[data-slot=switch-thumb]]:motion-reduce:transition-none"
                    onCheckedChange={(on) => onAutoNext(on)}
                  />
                </span>
              </div>
              <p className="text-[11px] leading-snug font-bold text-muted-foreground">
                Hết video ở Xem thì phát video kế trong danh sách; app tự hỏi
                YouTube danh sách và video đó. Hàng chờ tự phát cả khi tắt.
              </p>
            </div>
            {status !== 'ready' ? (
              <ListWaiting copy={copy} onRetry={retry} status={status} />
            ) : (
              <>
                <VideoList
                  current={{ videoId, label: 'Đang phát' }}
                  inert={false}
                  onOpen={(item) => {
                    close();
                    if (item.videoId === videoId) {
                      onStay();
                      return;
                    }
                    const index = list!.videos.findIndex(
                      (video) => video.videoId === item.videoId,
                    );
                    onPick(fromList(listRef(listed), list!, index));
                  }}
                  openError={null}
                  openingId={null}
                  queueing={{
                    hidden: videoId,
                    queued: (id) =>
                      queued.some((video) => video.videoId === id),
                    toggle,
                    note: (id) =>
                      fullFor === id ? (
                        <p aria-hidden="true" className="text-xs font-bold">
                          Hàng chờ đã đủ {MAX_QUEUE} video.
                        </p>
                      ) : null,
                  }}
                  videos={rows}
                />
                <ListMore
                  continuation={list?.continuation ?? null}
                  more={more}
                  onMore={readMore}
                />
              </>
            )}
          </section>
        </div>
      )}
    </BottomSheet>
  );
}
