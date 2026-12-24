/**
 * The queue (**Thêm vào hàng chờ**, mobile spec §6.3): the videos the learner
 * lined up, in the order of the taps, played before the open playlist or
 * channel. Only what a row showed is held, in app-session memory: nothing is
 * stored and lining a video up sends nothing.
 */
import { useSyncExternalStore } from 'react';

import type { YoutubeSearchItem } from '@/state/youtube-search';

export const MAX_QUEUE = 50;

type Videos = readonly YoutubeSearchItem[];

export type PlayQueue = {
  /** The same array until something changes. */
  items: () => Videos;
  /** Line a video up, or take it out when it is in already. */
  toggle: (video: YoutubeSearchItem) => 'added' | 'removed' | 'full';
  /** Play this one next; the others keep their order. */
  toFront: (videoId: string) => void;
  remove: (videoId: string) => void;
  clear: () => void;
  subscribe: (listener: () => void) => () => void;
};

export function createPlayQueue(): PlayQueue {
  let queue: Videos = [];
  const listeners = new Set<() => void>();
  const put = (next: Videos) => {
    if (next === queue) return;
    queue = next;
    for (const listener of [...listeners]) listener();
  };
  const remove = (videoId: string) => {
    const rest = queue.filter((video) => video.videoId !== videoId);
    if (rest.length < queue.length) put(rest);
  };
  return {
    items: () => queue,
    toggle(video) {
      if (queue.some((queued) => queued.videoId === video.videoId)) {
        remove(video.videoId);
        return 'removed';
      }
      if (queue.length >= MAX_QUEUE) return 'full';
      put([...queue, video]);
      return 'added';
    },
    toFront(videoId) {
      const at = queue.findIndex((video) => video.videoId === videoId);
      if (at <= 0) return;
      put([queue[at]!, ...queue.slice(0, at), ...queue.slice(at + 1)]);
    },
    remove,
    clear: () => {
      if (queue.length > 0) put([]);
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

export function useQueued(queue: PlayQueue): Videos {
  return useSyncExternalStore(queue.subscribe, queue.items);
}
