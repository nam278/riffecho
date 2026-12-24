/**
 * **Phát tiếp theo** (mobile spec §6.3): the videos the learner lined up, in
 * the order of the taps, played before the open playlist or channel. Only what
 * a result row showed is held, in app-session memory: nothing is stored and
 * lining a video up sends nothing.
 */
import { useSyncExternalStore } from 'react';

import type { YoutubeSearchItem } from '@/state/youtube-search';

export const MAX_QUEUE = 50;

type Videos = readonly YoutubeSearchItem[];

/** `video` one place up (-1) or down; the same list when it cannot move. */
export function moved(queue: Videos, videoId: string, step: -1 | 1): Videos {
  const from = queue.findIndex((video) => video.videoId === videoId);
  const to = from + step;
  if (from < 0 || to < 0 || to >= queue.length) return queue;
  const next = [...queue];
  [next[from], next[to]] = [next[to]!, next[from]!];
  return next;
}

export type PlayQueue = {
  /** The same array until something changes. */
  items: () => Videos;
  /** Line a video up, or take it out when it is in already. */
  toggle: (video: YoutubeSearchItem) => 'added' | 'removed' | 'full';
  move: (videoId: string, step: -1 | 1) => void;
  remove: (videoId: string) => void;
  clear: () => void;
  subscribe: (listener: () => void) => () => void;
  /** True the first time only: the offer to switch **Tự chuyển video** on. */
  takeSwitchOffer: () => boolean;
};

export function createPlayQueue(): PlayQueue {
  let queue: Videos = [];
  let offered = false;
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
    move: (videoId, step) => put(moved(queue, videoId, step)),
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
    takeSwitchOffer() {
      const first = !offered;
      offered = true;
      return first;
    },
  };
}

export function useQueued(queue: PlayQueue): Videos {
  return useSyncExternalStore(queue.subscribe, queue.items);
}
