/**
 * What Home shows in place of the recents (mobile spec §6.2): the search
 * results with their Video | Kênh filter, and the channel view on top. Kept
 * in memory for the app session so a trip to the Player returns here; never
 * stored. Each request follows a tap, and a reply that was superseded is
 * dropped (its `AbortSignal` is the generation).
 */
import { useCallback, useEffect, useRef, useState } from 'react';

import {
  ChannelNotFoundError,
  fetchChannelVideos,
  fetchMoreChannelVideos,
  type ChannelPage,
} from '@/state/youtube-channel';
import {
  searchYouTubeChannels,
  type YoutubeChannel,
  type YoutubeSearchItem,
  type YoutubeSearchResults,
} from '@/state/youtube-search';

export type ResultFilter = 'video' | 'channel';

export type ChannelList =
  | { status: 'loading' | 'error' }
  | { status: 'ready'; channels: YoutubeChannel[] };

export type ChannelView = {
  channel: YoutubeChannel;
  status: 'loading' | 'ready' | 'error' | 'missing';
  videos: YoutubeSearchItem[];
  continuation: string | null;
  /** The next page, asked for with "Xem thêm". */
  more: 'idle' | 'loading' | 'error';
};

export type Browse = YoutubeSearchResults & {
  /** '' while there are no search results. */
  query: string;
  filter: ResultFilter;
  /** The channels-only search, asked for when "Kênh" is picked. */
  channelList: ChannelList | null;
  view: ChannelView | null;
};

const NOTHING: Browse = {
  query: '',
  videos: [],
  channels: [],
  filter: 'video',
  channelList: null,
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
  const { channelList, view } = browse;
  return {
    ...browse,
    channelList:
      channelList?.status === 'loading' ? { status: 'error' } : channelList,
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

/** The reply's channel details, over what the tapped row already showed. */
function mergeChannel(
  shown: YoutubeChannel,
  read: ChannelPage['channel'],
): YoutubeChannel {
  if (read === null) return shown;
  return {
    channelId: shown.channelId,
    name: read.name || shown.name,
    handle: read.handle || shown.handle,
    subscribersText: read.subscribersText || shown.subscribersText,
    avatarUrl: read.avatarUrl || shown.avatarUrl,
  };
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
  const listRequest = useRef<AbortController | null>(null);
  const viewRequest = useRef<AbortController | null>(null);
  const pageBusy = useRef(false);

  useEffect(
    () => () => {
      listRequest.current?.abort();
      viewRequest.current?.abort();
    },
    [],
  );

  const patchView = useCallback(
    (change: (view: ChannelView) => ChannelView) => {
      update((current) =>
        current.view === null
          ? current
          : { ...current, view: change(current.view) },
      );
    },
    [update],
  );

  /** A new request for the channel view; whatever ran for it is dropped. */
  const startViewRequest = () => {
    viewRequest.current?.abort();
    pageBusy.current = false;
    viewRequest.current = new AbortController();
    return viewRequest.current;
  };

  const loadChannelList = async () => {
    const { query } = browseRef.current;
    listRequest.current?.abort();
    const request = new AbortController();
    listRequest.current = request;
    update((current) => ({ ...current, channelList: { status: 'loading' } }));
    let channelList: ChannelList;
    try {
      const channels = await searchYouTubeChannels(query, {
        signal: request.signal,
      });
      channelList = { status: 'ready', channels };
    } catch {
      channelList = { status: 'error' };
    }
    if (request.signal.aborted) return;
    update((current) => ({ ...current, channelList }));
  };

  const loadChannel = async (channel: YoutubeChannel) => {
    const request = startViewRequest();
    update((current) => ({
      ...current,
      view: {
        channel,
        status: 'loading',
        videos: [],
        continuation: null,
        more: 'idle',
      },
    }));
    try {
      const page = await fetchChannelVideos(channel.channelId, {
        signal: request.signal,
      });
      if (request.signal.aborted) return;
      patchView((view) => ({
        ...view,
        channel: mergeChannel(view.channel, page.channel),
        status: 'ready',
        videos: page.videos,
        continuation: page.continuation,
      }));
    } catch (error) {
      if (request.signal.aborted) return;
      const status =
        error instanceof ChannelNotFoundError ? 'missing' : 'error';
      patchView((view) => ({ ...view, status }));
    }
  };

  const loadMore = async () => {
    const token = browseRef.current.view?.continuation;
    const request = viewRequest.current ?? new AbortController();
    viewRequest.current = request;
    if (!token || pageBusy.current) return;
    pageBusy.current = true;
    patchView((view) => ({ ...view, more: 'loading' }));
    try {
      const page = await fetchMoreChannelVideos(token, {
        signal: request.signal,
      });
      if (request.signal.aborted) return;
      patchView((view) => {
        const seen = new Set(view.videos.map((video) => video.videoId));
        return {
          ...view,
          videos: [
            ...view.videos,
            ...page.videos.filter((video) => !seen.has(video.videoId)),
          ],
          continuation: page.continuation,
          more: 'idle',
        };
      });
    } catch {
      if (request.signal.aborted) return;
      patchView((view) => ({ ...view, more: 'error' }));
    }
    pageBusy.current = false;
  };

  return {
    browse,
    /** New search results replace everything shown before them. */
    showResults(query: string, results: YoutubeSearchResults) {
      listRequest.current?.abort();
      startViewRequest();
      update(() => ({ ...NOTHING, query, ...results }));
    },
    clear() {
      listRequest.current?.abort();
      startViewRequest();
      update(() => NOTHING);
    },
    setFilter(filter: ResultFilter) {
      update((current) => ({ ...current, filter }));
      if (filter === 'channel' && browseRef.current.channelList === null) {
        void loadChannelList();
      }
    },
    retryChannelList: () => void loadChannelList(),
    openChannel: (channel: YoutubeChannel) => void loadChannel(channel),
    closeChannel() {
      startViewRequest();
      update((current) => ({ ...current, view: null }));
    },
    loadMore: () => void loadMore(),
  };
}
