/**
 * The channel or playlist view inside Home (mobile spec §6.2, owner request
 * 2026-12-24): back, what the list is, its videos as the same cards as the
 * results, and "Xem thêm" for the next page — never an endless scroll.
 */
import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';

import { ArrowLeft, Loader2 } from 'lucide-react';

import { Button } from '@riff/components/ui/button';

import { scrollToCurrentRow } from '@/screens/scroll-to-row';
import { SECTION_TITLE } from '@/screens/SearchResults';
import {
  ChannelAvatar,
  channelMeta,
  playlistMeta,
  VideoList,
  type CurrentRow,
  type VideoOpening,
} from '@/screens/YoutubeCards';
import { viewId, type ListView } from '@/state/browse';

const COPY = {
  channel: {
    section: 'Video mới nhất',
    loading: 'Đang tải video…',
    missing: 'Không tìm thấy kênh này.',
    error: 'Không tải được video của kênh. Kiểm tra mạng rồi thử lại.',
    empty: 'Kênh này chưa có video.',
  },
  playlist: {
    section: 'Video trong playlist',
    loading: 'Đang tải playlist…',
    missing: 'Playlist này riêng tư hoặc không còn nữa.',
    error: 'Không tải được playlist. Kiểm tra mạng rồi thử lại.',
    empty: 'Playlist này chưa có video nào xem được.',
  },
};

export function ListPanel({
  view,
  backLabel,
  onBack,
  onRetry,
  onMore,
  videoOpening,
  pinned,
  current,
}: {
  view: ListView;
  backLabel: string;
  onBack: () => void;
  onRetry: () => void;
  onMore: () => void;
  videoOpening: VideoOpening;
  /** Stays on top while the list scrolls. */
  pinned?: ReactNode;
  /** The learner's own video, shown once the list that has it arrives. */
  current?: CurrentRow;
}) {
  const { kind, status, videos, continuation, more } = view;
  const copy = COPY[kind];
  const name =
    view.kind === 'channel'
      ? view.channel.name
      : view.playlist.title || 'Playlist YouTube';
  const meta =
    view.kind === 'channel'
      ? channelMeta(view.channel)
      : playlistMeta(view.playlist);
  // The header names the owner; a row names its channel only when it differs.
  const rows =
    view.kind === 'channel'
      ? videos
      : videos.map((video) =>
          video.channel === view.playlist.channel
            ? { ...video, channel: '' }
            : video,
        );
  // The tapped row is gone: the list's name takes the focus.
  const headingRef = useRef<HTMLHeadingElement>(null);
  const id = viewId(view);
  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
  }, [id]);
  // Once per reply: coming back to a list keeps the place left.
  const sectionRef = useRef<HTMLElement>(null);
  const awaitedRef = useRef(false);
  useLayoutEffect(() => {
    if (status === 'loading') awaitedRef.current = true;
    else if (status === 'ready' && awaitedRef.current) {
      awaitedRef.current = false;
      if (sectionRef.current) scrollToCurrentRow(sectionRef.current);
    }
  }, [status]);

  return (
    <section
      aria-label={`${kind === 'channel' ? 'Kênh' : 'Playlist'} ${name}`}
      className="flex flex-col gap-2"
      ref={sectionRef}
    >
      <div className="flex items-center gap-3">
        <Button
          aria-label={backLabel}
          className="size-11 shrink-0 rounded-xl"
          disabled={videoOpening.openingId !== null}
          onClick={onBack}
          size="icon"
          type="button"
          variant="outline"
        >
          <ArrowLeft aria-hidden="true" className="size-5" />
        </Button>
        {view.kind === 'channel' ? (
          <ChannelAvatar name={name} url={view.channel.avatarUrl} />
        ) : null}
        <div className="min-w-0 flex-1">
          <h2
            className={`text-base font-black outline-none ${
              kind === 'channel' ? 'truncate' : 'line-clamp-2 leading-snug'
            }`}
            ref={headingRef}
            tabIndex={-1}
          >
            {name}
          </h2>
          {meta !== '' ? (
            <p className="truncate text-xs text-muted-foreground">{meta}</p>
          ) : null}
        </div>
      </div>

      {pinned}

      <h3 className={SECTION_TITLE}>{copy.section}</h3>
      {status === 'loading' ? (
        <p
          aria-hidden="true"
          className="flex items-center gap-2 text-sm text-muted-foreground"
        >
          <Loader2 className="size-4 animate-spin motion-reduce:animate-none" />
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
            onClick={onRetry}
            type="button"
            variant="outline"
          >
            Thử lại
          </Button>
        </div>
      ) : (
        <>
          {videos.length === 0 ? (
            <p className="text-sm text-muted-foreground">{copy.empty}</p>
          ) : (
            <VideoList current={current} videos={rows} {...videoOpening} />
          )}
          {more === 'error' ? (
            <p className="text-sm font-bold text-destructive" role="alert">
              Không tải thêm được. Kiểm tra mạng rồi thử lại.
            </p>
          ) : null}
          {continuation !== null ? (
            // `aria-disabled`, not `disabled`: the focus stays while loading.
            <Button
              aria-disabled={more === 'loading' || undefined}
              className="min-h-11 w-full"
              onClick={onMore}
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
  );
}
