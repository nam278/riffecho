/**
 * Rows of the YouTube results on Home (mobile spec §6.2): a video card, the
 * same in the results and the list views, a compact channel row and a
 * playlist row. One border each, the whole row being the tap surface; a video
 * card has **Phát tiếp theo** beside it.
 */
import { useId, useState, type ReactNode } from 'react';

import { Check, ChevronRight, ListPlus, Loader2 } from 'lucide-react';

import { Button } from '@riff/components/ui/button';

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

/** Narrower on a small screen, so a title fits beside the queue button. */
const ROW_THUMB_BESIDE =
  'aspect-video w-[min(6rem,22vw)] shrink-0 rounded-md bg-muted object-cover';

/** What a video list needs from Home's one-open-at-a-time state. */
export type VideoOpening = {
  /** Something is loading: taps are ignored, focus stays. */
  inert: boolean;
  openingId: string | null;
  openError: { videoId: string; message: string } | null;
  onOpen: (item: YoutubeSearchItem) => void;
  queueing: Queueing;
};

/** The one row of a list to point out, and what it is called. */
export type CurrentRow = { videoId: string; label: string };

/** What **Phát tiếp theo** needs beside each row. */
export type Queueing = {
  /** 1 = plays next; 0 = not queued. */
  place: (videoId: string) => number;
  toggle: (item: YoutubeSearchItem) => void;
  /** A line under one row: the queue is full, or auto-next is off. */
  note: (videoId: string) => ReactNode;
  /** A row without the button: the video playing now. */
  hidden?: string;
};

export function VideoList({
  videos,
  inert,
  openingId,
  openError,
  onOpen,
  queueing,
  current,
}: VideoOpening & { videos: YoutubeSearchItem[]; current?: CurrentRow }) {
  return (
    <ul className="flex flex-col gap-2">
      {videos.map((item) => (
        <li key={item.videoId}>
          <VideoCard
            current={
              current?.videoId === item.videoId ? current.label : undefined
            }
            error={
              openError?.videoId === item.videoId ? openError.message : null
            }
            inert={inert}
            item={item}
            note={queueing.note(item.videoId)}
            onOpen={() => onOpen(item)}
            onQueue={
              queueing.hidden === item.videoId
                ? undefined
                : () => queueing.toggle(item)
            }
            opening={openingId === item.videoId}
            place={queueing.place(item.videoId)}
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
  place,
  onQueue,
  note,
  current,
}: {
  item: YoutubeSearchItem;
  inert: boolean;
  opening: boolean;
  error: string | null;
  onOpen: () => void;
  place: number;
  onQueue: (() => void) | undefined;
  note: ReactNode;
  /** Set on the learner's own row: **Đang học**. */
  current?: string;
}) {
  const currentId = useId();
  const meta = [
    item.channel,
    item.durationText,
    viViews(item.viewCountText ?? ''),
    viPublished(item.publishedText ?? ''),
  ]
    .filter((part) => part !== undefined && part !== '')
    .join(' · ');
  return (
    <div
      className={`${ROW_CARD} flex flex-wrap items-center ${current ? 'bg-muted' : ''}`}
    >
      <button
        aria-busy={opening || undefined}
        aria-current={current ? 'true' : undefined}
        aria-describedby={current ? currentId : undefined}
        aria-disabled={inert || undefined}
        aria-label={`Mở ${item.title}`}
        className={ROW_TAP}
        onClick={onOpen}
        type="button"
      >
        {item.thumbnailUrl !== '' ? (
          <img
            alt=""
            className={ROW_THUMB_BESIDE}
            loading="lazy"
            src={item.thumbnailUrl}
          />
        ) : null}
        <span className="min-w-0 flex-1">
          {current ? (
            <span
              className="mb-0.5 inline-block rounded bg-primary px-1 text-[0.6875rem] leading-4 font-bold text-primary-foreground"
              id={currentId}
            >
              {current}
            </span>
          ) : null}
          <span className="line-clamp-2 text-sm leading-snug font-bold break-words">
            {item.title}
          </span>
          {meta !== '' ? (
            <span className="block truncate text-xs text-muted-foreground">
              {meta}
            </span>
          ) : null}
        </span>
      </button>
      {/* Beside the tap surface, never inside it. Queued: its place. 44px
          whatever the text size, so large text leaves room for the title. */}
      {onQueue ? (
      <Button
        aria-label={`${place > 0 ? 'Bỏ khỏi hàng chờ' : 'Phát tiếp theo'}: ${item.title}`}
        className="mr-1 size-[44px] shrink-0 flex-col gap-0 text-[11px] leading-none font-bold tabular-nums"
        data-queue-add={item.videoId}
        onClick={onQueue}
        size="icon"
        type="button"
        variant={place > 0 ? 'default' : 'ghost'}
      >
        {place > 0 ? (
          <>
            <Check aria-hidden="true" className="size-4" />
            {place}
          </>
        ) : (
          <ListPlus aria-hidden="true" className="size-5" />
        )}
      </Button>
      ) : null}
      {note !== null ? (
        <div className="flex w-full px-2 pb-2">{note}</div>
      ) : null}
      {opening ? (
        <p
          aria-hidden="true"
          className="flex w-full items-center gap-2 px-2 pb-2 text-xs font-bold text-muted-foreground"
        >
          <Loader2
            aria-hidden="true"
            className="size-4 animate-spin motion-reduce:animate-none"
          />
          Đang mở…
        </p>
      ) : null}
      {error !== null ? (
        <p
          className="w-full px-2 pb-2 text-xs font-bold text-destructive"
          role="alert"
        >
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
