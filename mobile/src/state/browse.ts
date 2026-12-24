/**
 * What Home shows in place of the recents (mobile spec §6.2): the search
 * results with their Video | Kênh | Playlist filter, and one channel or
 * playlist view on top. Kept in memory for the app session so a trip to the
 * Player returns here; never stored. Each request follows a tap, and a reply
 * that was superseded is dropped (its `AbortSignal` is the generation).
 */
import { useCallback, useEffect, useRef, useState } from 'react';

import type { PlaylistOpen } from '@/state/playlist-recents';
import type { VideoSource } from '@/state/video-source';
import {
  ChannelNotFoundError,
  fetchChannelVideos,
  fetchMoreChannelVideos,
} from '@/state/youtube-channel';
import { videoCount } from '@/state/youtube-format';
import {
  fetchMorePlaylistVideos,
  fetchPlaylistVideos,
  PlaylistUnavailableError,
} from '@/state/youtube-playlist';
import {
  searchYouTubeChannels,
  searchYouTubePlaylists,
  type YoutubeChannel,
  type YoutubePlaylist,
  type YoutubeSearchItem,
  type YoutubeSearchResults,
} from '@/state/youtube-search';

export type ResultFilter = 'video' | 'channel' | 'playlist';

/** The filters that have a search of their own, sent when first picked. */
type ListFilter = Exclude<ResultFilter, 'video'>;
type Found = { channel: YoutubeChannel; playlist: YoutubePlaylist };

export type SearchList<T> =
  | { status: 'loading' | 'error' }
  | { status: 'ready'; items: T[] };

type SearchLists = { [K in ListFilter]: SearchList<Found[K]> | null };

const SEARCHES = {
  channel: searchYouTubeChannels,
  playlist: searchYouTubePlaylists,
};

/** What a list view is of. */
export type ViewTarget =
  | { kind: 'channel'; channel: YoutubeChannel }
  | { kind: 'playlist'; playlist: YoutubePlaylist };

export type ListView = ViewTarget & {
  status: 'loading' | 'ready' | 'error' | 'missing';
  videos: YoutubeSearchItem[];
  continuation: string | null;
  /** The next page, asked for with "Xem thêm". */
  more: 'idle' | 'loading' | 'error';
};

export function viewId(target: ViewTarget): string {
  return target.kind === 'channel'
    ? target.channel.channelId
    : target.playlist.playlistId;
}

/** What a video opened from a playlist is remembered with. */
export function playlistOpen(
  source: VideoSource | undefined,
  view: ListView | null = null,
): PlaylistOpen | undefined {
  if (source?.kind !== 'playlist') return undefined;
  const listed = view?.kind === 'playlist' ? view.playlist : null;
  return {
    playlistId: source.playlistId,
    title: source.title ?? '',
    channel: listed?.channel ?? '',
    videoCount: videoCount(listed?.videoCountText ?? ''),
    // A row of 0 is a video the list did not have.
    position: source.row || source.linkIndex,
  };
}

/** The source of a video picked in this view. */
export function sourceFrom(view: ListView, videoId: string): VideoSource {
  const row = view.videos.findIndex((video) => video.videoId === videoId) + 1;
  return view.kind === 'channel'
    ? {
        kind: 'channel',
        channelId: view.channel.channelId,
        name: view.channel.name,
        row,
      }
    : {
        kind: 'playlist',
        playlistId: view.playlist.playlistId,
        title: view.playlist.title || null,
        row,
        linkIndex: null,
      };
}

export type Browse = YoutubeSearchResults & {
  /** '' while there are no search results. */
  query: string;
  filter: ResultFilter;
  lists: SearchLists;
  view: ListView | null;
};

const NOTHING: Browse = {
  query: '',
  videos: [],
  channels: [],
  filter: 'video',
  lists: { channel: null, playlist: null },
  view: null,
};

/** Held by the app shell, so it outlives the Home screen. */
export type BrowseMemory = {
  browse: Browse;
  /** Where Home was scrolled, and where the results were under a channel. */
  scrollTop: number;
  resultsScrollTop: number;
};

export function createBrowseMemory(): BrowseMemory {
  return { browse: NOTHING, scrollTop: 0, resultsScrollTop: 0 };
}

/**
 * What was still loading when Home was left was cancelled: show it as failed,
 * with its retry, rather than sending it again unasked.
 */
function settled(browse: Browse): Browse {
  const { lists, view } = browse;
  const stopped = <T,>(list: SearchList<T> | null): SearchList<T> | null =>
    list?.status === 'loading' ? { status: 'error' } : list;
  return {
    ...browse,
    lists: {
      channel: stopped(lists.channel),
      playlist: stopped(lists.playlist),
    },
    view:
      view === null
        ? null
        : {
            ...view,
            status: view.status === 'loading' ? 'error' : view.status,
            more: view.more === 'loading' ? 'idle' : view.more,
          },
  };
}

/** The reply's details, over what the tapped row already showed. */
function merged<T extends object>(shown: T, read: T | null): T {
  if (read === null) return shown;
  return Object.fromEntries(
    Object.entries(shown).map(([key, value]) => [
      key,
      read[key as keyof T] || value,
    ]),
  ) as T;
}

/** The first page of a view, with what its reply says about the list. */
async function firstPage(target: ViewTarget, signal: AbortSignal) {
  if (target.kind === 'channel') {
    const page = await fetchChannelVideos(target.channel.channelId, { signal });
    const channel = merged(target.channel, page.channel);
    return { page, target: { kind: target.kind, channel } };
  }
  const page = await fetchPlaylistVideos(target.playlist.playlistId, {
    signal,
  });
  const playlist = merged(target.playlist, page.playlist);
  return { page, target: { kind: target.kind, playlist } };
}

export function useBrowse(memory: BrowseMemory) {
  const [browse, setBrowse] = useState(() => settled(memory.browse));
  // Read by the event handlers, which may run twice before a render.
  const browseRef = useRef(browse);
  const update = useCallback(
    (change: (current: Browse) => Browse) => {
      const next = change(browseRef.current);
      browseRef.current = next;
      memory.browse = next;
      setBrowse(next);
    },
    [memory],
  );
  // One per filter: picking Playlist does not cut off the channel search.
  const listRequests = useRef<Partial<Record<ListFilter, AbortController>>>({});
  const viewRequest = useRef<AbortController | null>(null);
  const pageBusy = useRef(false);

  const abortListSearches = useCallback(() => {
    for (const request of Object.values(listRequests.current)) request.abort();
  }, []);

  useEffect(
    () => () => {
      abortListSearches();
      viewRequest.current?.abort();
    },
    [abortListSearches],
  );

  const patchView = useCallback(
    (change: (view: ListView) => ListView) => {
      update((current) =>
        current.view === null
          ? current
          : { ...current, view: change(current.view) },
      );
    },
    [update],
  );

  /** A new request for the list view; whatever ran for it is dropped. */
  const startViewRequest = () => {
    viewRequest.current?.abort();
    pageBusy.current = false;
    viewRequest.current = new AbortController();
    return viewRequest.current;
  };

  const loadList = async <K extends ListFilter>(filter: K) => {
    const { query } = browseRef.current;
    listRequests.current[filter]?.abort();
    const request = new AbortController();
    listRequests.current[filter] = request;
    const show = (list: SearchList<Found[K]>) =>
      update((current) => ({
        ...current,
        lists: { ...current.lists, [filter]: list },
      }));
    show({ status: 'loading' });
    let list: SearchList<Found[K]>;
    try {
      const search = SEARCHES[filter] as (
        words: string,
        options: { signal: AbortSignal },
      ) => Promise<Found[K][]>;
      list = {
        status: 'ready',
        items: await search(query, { signal: request.signal }),
      };
    } catch {
      list = { status: 'error' };
    }
    if (!request.signal.aborted) show(list);
  };

  const openView = async (target: ViewTarget) => {
    const request = startViewRequest();
    const shown = {
      status: 'loading' as const,
      videos: [],
      continuation: null,
      more: 'idle' as const,
    };
    update((current) => ({
      ...current,
      view:
        target.kind === 'channel'
          ? { kind: target.kind, channel: target.channel, ...shown }
          : { kind: target.kind, playlist: target.playlist, ...shown },
    }));
    try {
      const read = await firstPage(target, request.signal);
      if (request.signal.aborted) return;
      patchView((view) => ({
        ...view,
        ...read.target,
        status: 'ready',
        videos: read.page.videos,
        continuation: read.page.continuation,
      }));
    } catch (error) {
      if (request.signal.aborted) return;
      const status =
        error instanceof ChannelNotFoundError ||
        error instanceof PlaylistUnavailableError
          ? 'missing'
          : 'error';
      patchView((view) => ({ ...view, status }));
    }
  };

  const loadMore = async () => {
    const view = browseRef.current.view;
    const token = view?.continuation;
    const request = viewRequest.current ?? new AbortController();
    viewRequest.current = request;
    if (!token || pageBusy.current) return;
    pageBusy.current = true;
    patchView((current) => ({ ...current, more: 'loading' }));
    try {
      const fetchMore =
        view.kind === 'channel'
          ? fetchMoreChannelVideos
          : fetchMorePlaylistVideos;
      const page = await fetchMore(token, { signal: request.signal });
      if (request.signal.aborted) return;
      patchView((current) => {
        const seen = new Set(current.videos.map((video) => video.videoId));
        return {
          ...current,
          videos: [
            ...current.videos,
            ...page.videos.filter((video) => !seen.has(video.videoId)),
          ],
          continuation: page.continuation,
          more: 'idle',
        };
      });
    } catch {
      if (request.signal.aborted) return;
      patchView((current) => ({ ...current, more: 'error' }));
    }
    pageBusy.current = false;
  };

  return {
    browse,
    /** New search results replace everything shown before them. */
    showResults(query: string, results: YoutubeSearchResults) {
      abortListSearches();
      startViewRequest();
      update(() => ({ ...NOTHING, query, ...results }));
    },
    clear() {
      abortListSearches();
      startViewRequest();
      update(() => NOTHING);
    },
    setFilter(filter: ResultFilter) {
      update((current) => ({ ...current, filter }));
      if (filter !== 'video' && browseRef.current.lists[filter] === null) {
        void loadList(filter);
      }
    },
    retryList: (filter: ListFilter) => void loadList(filter),
    openView: (target: ViewTarget) => void openView(target),
    closeView() {
      startViewRequest();
      update((current) => ({ ...current, view: null }));
    },
    loadMore: () => void loadMore(),
  };
}
