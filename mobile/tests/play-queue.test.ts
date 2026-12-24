/**
 * **Thêm vào hàng chờ** (mobile spec §6.3): the videos lined up by the learner,
 * in the order of the taps, for this app run only.
 */
import { describe, expect, it, vi } from 'vitest';

import { createPlayQueue, MAX_QUEUE } from '@/state/play-queue';
import type { YoutubeSearchItem } from '@/state/youtube-search';

const video = (videoId: string): YoutubeSearchItem => ({
  videoId,
  title: `Video ${videoId}`,
  channel: 'Lauren',
  durationText: '5:00',
  thumbnailUrl: '',
});

const ids = (queue: { items: () => readonly { videoId: string }[] }) =>
  queue.items().map((item) => item.videoId);

function filled(...names: string[]) {
  const queue = createPlayQueue();
  for (const name of names) queue.toggle(video(name));
  return queue;
}

describe('adding and taking out', () => {
  it('lines videos up in the order of the taps', () => {
    expect(ids(filled('c', 'a', 'b'))).toEqual(['c', 'a', 'b']);
  });

  it('takes a queued video out on a second tap, never twice in', () => {
    const queue = filled('a', 'b');

    expect(queue.toggle(video('a'))).toBe('removed');
    expect(ids(queue)).toEqual(['b']);
    expect(queue.toggle(video('a'))).toBe('added');
    expect(ids(queue)).toEqual(['b', 'a']);
  });

  it(`holds ${MAX_QUEUE} at most, and still takes one out when full`, () => {
    const names = Array.from({ length: MAX_QUEUE }, (_, i) => `v${i}`);
    const queue = filled(...names);

    expect(queue.toggle(video('one more'))).toBe('full');
    expect(queue.items()).toHaveLength(MAX_QUEUE);
    expect(queue.toggle(video('v0'))).toBe('removed');
    expect(queue.toggle(video('one more'))).toBe('added');
  });

  it('removes one and clears all', () => {
    const queue = filled('a', 'b', 'c');

    queue.remove('b');
    expect(ids(queue)).toEqual(['a', 'c']);
    queue.clear();
    expect(ids(queue)).toEqual([]);
  });
});

describe('the order', () => {
  it('puts one video first, the others keeping theirs', () => {
    const queue = filled('a', 'b', 'c');

    queue.toFront('c');

    expect(ids(queue)).toEqual(['c', 'a', 'b']);
  });

  it('stays as it is for the first one and for a video not queued', () => {
    const queue = filled('a', 'b');
    const before = queue.items();

    queue.toFront('a');
    queue.toFront('z');

    expect(queue.items()).toBe(before);
  });
});

describe('who is told', () => {
  it('hears every change and nothing else', () => {
    const queue = filled('a', 'b');
    const heard = vi.fn();
    const stop = queue.subscribe(heard);
    const before = queue.items();

    queue.remove('z');
    queue.toFront('a');
    expect(heard).not.toHaveBeenCalled();
    // The same list until it changes, for React.
    expect(queue.items()).toBe(before);

    queue.toFront('b');
    queue.remove('a');
    queue.clear();
    queue.clear();
    expect(heard).toHaveBeenCalledTimes(3);
    stop();
    queue.toggle(video('c'));
    expect(heard).toHaveBeenCalledTimes(3);
  });
});
