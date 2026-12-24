/**
 * Rows of the YouTube results on Home (mobile spec §6.2): a video card, the
 * same in the results and the list views, a compact channel row and a
 * playlist row. One border each, the whole row being the tap surface.
 */
import { useState } from 'react';

import { ChevronRight, Loader2 } from 'lucide-react';

import { ROW_CARD, ROW_TAP } from '@/screens/card-row';
import {
  viPublished,
  viSubscribers,
  viVideoCount,
  viViews,
} from '@/state/youtube-format';
import type {
  YoutubeChannel,
  YoutubePlaylist,
  YoutubeSearchItem,
} from '@/state/youtube-search';

export const ROW_THUMB =
  'aspect-video w-24 shrink-0 rounded-md bg-muted object-cover';

/** What a video list needs from Home's one-open-at-a-time state. */
export type VideoOpening = {
  /** Something is loading: taps are ignored, focus stays. */
  inert: boolean;
  openingId: string | null;
  openError: { videoId: string; message: string } | null;
  onOpen: (item: YoutubeSearchItem) => void;
};

export function VideoList({
  videos,
  inert,
  openingId,
  openError,
  onOpen,
}: VideoOpening & { videos: YoutubeSearchItem[] }) {
  return (
    <ul className="flex flex-col gap-2">
      {videos.map((item) => (
        <li key={item.videoId}>
          <VideoCard
            error={
              openError?.videoId === item.videoId ? openError.message : null
            }
            inert={inert}
            item={item}
            onOpen={() => onOpen(item)}
            opening={openingId === item.videoId}
          />
        </li>
      ))}
    </ul>
  );
}

function VideoCard({
  item,
  inert,
  opening,
  error,
  onOpen,
}: {
  item: YoutubeSearchItem;
  inert: boolean;
  opening: boolean;
  error: string | null;
  onOpen: () => void;
}) {
  const meta = [
    item.channel,
    item.durationText,
    viViews(item.viewCountText ?? ''),
    viPublished(item.publishedText ?? ''),
  ]
    .filter((part) => part !== undefined && part !== '')
    .join(' · ');
  return (
    <div className={ROW_CARD}>
      <button
        aria-busy={opening || undefined}
        aria-disabled={inert || undefined}
        aria-label={`Mở ${item.title}`}
        className={ROW_TAP}
        onClick={onOpen}
        type="button"
      >
        {item.thumbnailUrl !== '' ? (
          <img
            alt=""
            className={ROW_THUMB}
            loading="lazy"
            src={item.thumbnailUrl}
          />
        ) : null}
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 text-sm leading-snug font-bold">
            {item.title}
          </span>
          {meta !== '' ? (
            <span className="block truncate text-xs text-muted-foreground">
              {meta}
            </span>
          ) : null}
        </span>
      </button>
      {opening ? (
        <p
          aria-hidden="true"
          className="flex items-center gap-2 px-2 pb-2 text-xs font-bold text-muted-foreground"
        >
          <Loader2
            aria-hidden="true"
            className="size-4 animate-spin motion-reduce:animate-none"
          />
          Đang mở…
        </p>
      ) : null}
      {error !== null ? (
        <p className="px-2 pb-2 text-xs font-bold text-destructive" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/**
 * The first letter on a muted circle, and the channel's image over it once it
 * has loaded: a slow or broken image never shows the broken-picture icon.
 */
export function ChannelAvatar({ name, url }: { name: string; url: string }) {
  const [loaded, setLoaded] = useState('');
  const [failed, setFailed] = useState('');
  const [letter = ''] = Array.from(name.replace(/^@/, '').trim());
  return (
    <span
      aria-hidden="true"
      className="relative grid size-11 shrink-0 place-items-center overflow-hidden rounded-full bg-muted text-lg font-black text-muted-foreground uppercase"
    >
      {letter}
      {url !== '' && failed !== url ? (
        <img
          alt=""
          className={`absolute inset-0 size-full object-cover ${loaded === url ? '' : 'opacity-0'}`}
          loading="lazy"
          onError={() => setFailed(url)}
          onLoad={() => setLoaded(url)}
          src={url}
        />
      ) : null}
    </span>
  );
}

/** `@handle · 2 Tr người đăng ký`, whichever the reply had. */
export function channelMeta(channel: YoutubeChannel): string {
  return [channel.handle, viSubscribers(channel.subscribersText)]
    .filter((part) => part !== '')
    .join(' · ');
}

export function ChannelList({
  channels,
  inert,
  label,
  onOpen,
}: {
  channels: YoutubeChannel[];
  inert: boolean;
  label: string;
  onOpen: (channel: YoutubeChannel) => void;
}) {
  return (
    <ul aria-label={label} className="flex flex-col gap-2">
      {channels.map((channel) => (
        <li key={channel.channelId}>
          <div className={ROW_CARD}>
            <button
              aria-disabled={inert || undefined}
              aria-label={`Mở kênh ${channel.name}`}
              className={ROW_TAP}
              data-list-row={channel.channelId}
              onClick={() => {
                if (!inert) onOpen(channel);
              }}
              type="button"
            >
              <ChannelAvatar name={channel.name} url={channel.avatarUrl} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-bold">
                  {channel.name}
                </span>
                {channelMeta(channel) !== '' ? (
                  <span className="block truncate text-xs text-muted-foreground">
                    {channelMeta(channel)}
                  </span>
                ) : null}
              </span>
              <ChevronRight
                aria-hidden="true"
                className="size-5 shrink-0 text-muted-foreground"
              />
            </button>
          </div>
        </li>
      ))}
    </ul>
  );
}

/** `33 video · Channel`, the count first so it is never the part cut off. */
export function playlistMeta(playlist: YoutubePlaylist): string {
  return [viVideoCount(playlist.videoCountText), playlist.channel]
    .filter((part) => part !== '')
    .join(' · ');
}

export function PlaylistList({
  playlists,
  inert,
  onOpen,
}: {
  playlists: YoutubePlaylist[];
  inert: boolean;
  onOpen: (playlist: YoutubePlaylist) => void;
}) {
  return (
    <ul aria-label="Playlist" className="flex flex-col gap-2">
      {playlists.map((playlist) => (
        <li key={playlist.playlistId}>
          <div className={ROW_CARD}>
            <button
              aria-disabled={inert || undefined}
              aria-label={`Mở playlist ${playlist.title}`}
              className={ROW_TAP}
              data-list-row={playlist.playlistId}
              onClick={() => {
                if (!inert) onOpen(playlist);
              }}
              type="button"
            >
              {playlist.thumbnailUrl !== '' ? (
                <img
                  alt=""
                  className={ROW_THUMB}
                  loading="lazy"
                  src={playlist.thumbnailUrl}
                />
              ) : null}
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 text-sm leading-snug font-bold">
                  {playlist.title}
                </span>
                {playlistMeta(playlist) !== '' ? (
                  <span className="block truncate text-xs text-muted-foreground">
                    {playlistMeta(playlist)}
                  </span>
                ) : null}
              </span>
            </button>
          </div>
        </li>
      ))}
    </ul>
  );
}
