/**
 * The sheet behind the bar under the video (mobile spec §6.3, owner
 * 2026-12-24): the queue, then the list being studied with **Tự chuyển
 * video** on its heading line. A tapped video plays and the sheet closes.
 */
import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';

import { Loader2 } from 'lucide-react';

import { Button } from '@riff/components/ui/button';
import { Switch } from '@riff/components/ui/switch';

import { BottomSheet } from '@/app/BottomSheet';
import { QueuePanel } from '@/screens/QueuePanel';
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
    loading: 'Đang tải video…',
    missing: 'Không tìm thấy kênh này.',
    error: 'Không tải được video của kênh.',
  },
  playlist: {
    section: 'Video trong playlist',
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
  // Once, when the list is first there.
  const shownRef = useRef(false);
  useLayoutEffect(() => {
    const section = listRefElement.current;
    if (status !== 'ready' || shownRef.current || section === null) return;
    shownRef.current = true;
    scrollToCurrentRow(section);
  }, [status]);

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
          : `Đã thêm “${item.title}” vào hàng chờ, vị trí ${session.queue.items().length}.`,
    );
  };

  // The last one gone takes its controls along: the focus stays in the sheet.
  const countRef = useRef(queued.length);
  useEffect(() => {
    const before = countRef.current;
    countRef.current = queued.length;
    if (queued.length > 0 || before === 0) return;
    if (document.activeElement !== document.body) return;
    document
      .querySelector<HTMLElement>('[role="dialog"] button[aria-label="Đóng"]')
      ?.focus();
  }, [queued.length]);

  const queueOnly = listed === undefined;
  return (
    <BottomSheet
      fixed={
        !queueOnly && place !== '' ? (
          <p className="text-xs font-bold text-muted-foreground tabular-nums">
            {place}
          </p>
        ) : undefined
      }
      onClose={onClose}
      returnFocus={returnFocus}
      title={queueOnly ? `Hàng chờ · ${queued.length}` : name}
    >
      {(close) => (
        <div className="flex flex-col gap-3">
          <p className="sr-only" data-queue-announcement="" role="status">
            {said}
          </p>
          {queued.length > 0 ? (
            <QueuePanel
              onAnnounce={setSaid}
              onPlay={(video) => {
                close();
                onPick(fromQueue(video, { videoId, source }));
              }}
              queue={session.queue}
              titled={!queueOnly}
            />
          ) : null}
          {queueOnly && queued.length === 0 ? (
            <p className="text-sm text-muted-foreground">Hàng chờ trống.</p>
          ) : null}
          {listed && copy ? (
            <section
              aria-label={copy.section}
              className="flex flex-col gap-2"
              data-sheet-list=""
              ref={listRefElement}
            >
              <div>
                {/* The switch governs this list only. */}
                <div className="flex flex-wrap items-center justify-between gap-x-3">
                  <h3 className={SECTION_TITLE}>{copy.section}</h3>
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
                  Hết video ở Xem thì phát video kế; app tự hỏi YouTube danh
                  sách và video đó.
                </p>
              </div>
              {status === 'loading' ? (
                <p className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Loader2
                    aria-hidden="true"
                    className="size-4 animate-spin motion-reduce:animate-none"
                  />
                  {copy.loading}
                </p>
              ) : status === 'missing' ? (
                <p className="text-sm font-bold text-destructive" role="alert">
                  {copy.missing}
                </p>
              ) : status === 'error' ? (
                <div className="flex flex-col items-start gap-2">
                  <p className="text-sm font-bold text-destructive" role="alert">
                    {copy.error}
                  </p>
                  <Button
                    className="min-h-11 px-3"
                    onClick={retry}
                    type="button"
                    variant="outline"
                  >
                    Thử lại
                  </Button>
                </div>
              ) : (
                <>
                  <VideoList
                    current={{ videoId, label: 'Đang phát' }}
                    inert={false}
                    onOpen={(item) => {
                      close();
                      const index = list!.videos.findIndex(
                        (video) => video.videoId === item.videoId,
                      );
                      if (item.videoId === videoId) return;
                      onPick(fromList(listRef(listed), list!, index));
                    }}
                    openError={null}
                    openingId={null}
                    queueing={{
                      hidden: videoId,
                      place: (id) =>
                        queued.findIndex((video) => video.videoId === id) + 1,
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
                  {more === 'error' ? (
                    <p
                      className="text-sm font-bold text-destructive"
                      role="alert"
                    >
                      Không tải thêm được. Kiểm tra mạng rồi thử lại.
                    </p>
                  ) : null}
                  {list && list.continuation !== null ? (
                    // `aria-disabled`: the focus stays while loading.
                    <Button
                      aria-disabled={more === 'loading' || undefined}
                      className="min-h-11 w-full"
                      onClick={readMore}
                      type="button"
                      variant="outline"
                    >
                      {more === 'loading'
                        ? 'Đang tải…'
                        : more === 'error'
                          ? 'Thử lại'
                          : 'Xem thêm'}
                    </Button>
                  ) : null}
                </>
              )}
            </section>
          ) : null}
        </div>
      )}
    </BottomSheet>
  );
}
