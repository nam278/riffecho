/**
 * The channel view inside Home (mobile spec §6.2, owner request 2026-12-24):
 * back, the channel, its newest videos as the same cards as the results, and
 * "Xem thêm" for the next page — never an endless scroll.
 */
import { useEffect, useRef } from 'react';

import { ArrowLeft, Loader2 } from 'lucide-react';

import { Button } from '@riff/components/ui/button';

import { SECTION_TITLE } from '@/screens/SearchResults';
import {
  ChannelAvatar,
  channelMeta,
  VideoList,
  type VideoOpening,
} from '@/screens/YoutubeCards';
import type { ChannelView } from '@/state/browse';

export function ChannelPanel({
  view,
  backLabel,
  onBack,
  onRetry,
  onMore,
  videoOpening,
}: {
  view: ChannelView;
  backLabel: string;
  onBack: () => void;
  onRetry: () => void;
  onMore: () => void;
  videoOpening: VideoOpening;
}) {
  const { channel, status, videos, continuation, more } = view;
  // The tapped row is gone: the channel's name takes the focus.
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
  }, [channel.channelId]);

  return (
    <section aria-label={`Kênh ${channel.name}`} className="flex flex-col gap-2">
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
        <ChannelAvatar name={channel.name} url={channel.avatarUrl} />
        <div className="min-w-0 flex-1">
          <h2
            className="truncate text-base font-black outline-none"
            ref={headingRef}
            tabIndex={-1}
          >
            {channel.name}
          </h2>
          {channelMeta(channel) !== '' ? (
            <p className="truncate text-xs text-muted-foreground">
              {channelMeta(channel)}
            </p>
          ) : null}
        </div>
      </div>

      <h3 className={SECTION_TITLE}>Video mới nhất</h3>
      {status === 'loading' ? (
        <p
          aria-hidden="true"
          className="flex items-center gap-2 text-sm text-muted-foreground"
        >
          <Loader2 className="size-4 animate-spin motion-reduce:animate-none" />
          Đang tải video…
        </p>
      ) : status === 'missing' ? (
        <p className="text-sm font-bold text-destructive" role="alert">
          Không tìm thấy kênh này.
        </p>
      ) : status === 'error' ? (
        <div className="flex flex-col items-start gap-2">
          <p className="text-sm font-bold text-destructive" role="alert">
            Không tải được video của kênh. Kiểm tra mạng rồi thử lại.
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
            <p className="text-sm text-muted-foreground">
              Kênh này chưa có video.
            </p>
          ) : (
            <VideoList videos={videos} {...videoOpening} />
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
