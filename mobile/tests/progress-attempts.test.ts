import { describe, expect, it, vi } from 'vitest';

import type { Progress, RiffStorage } from '@riff/lib/storage';

import { appendSegmentAttempt } from '@/state/progress-attempts';

function fakeStorage(initial: Progress | null) {
  let saved: Progress | null = initial;
  const storage = {
    getProgress: vi.fn(async () => saved),
    enqueueProgress: vi.fn((_videoId: string, progress: Progress) => {
      saved = progress;
    }),
    flush: vi.fn(async () => undefined),
  };
  return {
    storage: storage as unknown as RiffStorage,
    saved: () => saved,
  };
}

describe('appendSegmentAttempt', () => {
  it('creates progress with one attempt for an unseen sentence', async () => {
    const fake = fakeStorage(null);
    const next = await appendSegmentAttempt(fake.storage, 'vid', 'seg_1000');
    expect(next.riffState['seg_1000']).toMatchObject({
      status: 'new',
      repeats: 1,
      attempts: 1,
      goodCount: 0,
    });
    expect(fake.saved()).toEqual(next);
  });

  it('increments attempts and preserves status/goodCount', async () => {
    const existing: Progress = {
      activeSegmentId: 'seg_1000',
      loopMarks: [],
      riffState: {
        seg_1000: {
          status: 'good',
          repeats: 1,
          attempts: 2,
          goodCount: 1,
          lastAt: 5,
        },
      },
      lastOpenedAt: 5,
    };
    const fake = fakeStorage(existing);
    const next = await appendSegmentAttempt(fake.storage, 'vid', 'seg_1000');
    expect(next.riffState['seg_1000']).toMatchObject({
      status: 'good',
      attempts: 3,
      goodCount: 1,
    });
    expect(next.activeSegmentId).toBe('seg_1000');
  });
});
